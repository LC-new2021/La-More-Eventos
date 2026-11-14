export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { enviarSmsCartao } from '@/lib/sms';
import { logSupportAction } from '@/lib/audit';
import { normalizarTexto, normalizarDigitos, contemTexto, compararTextos } from '@/lib/normalize';

// GET — busca por nome, CPF, celular ou código
export async function GET(req) {
  try {
    const session = await getServerSession(authOptions);
    const { searchParams } = new URL(req.url);
    const q = searchParams.get('q') || '';
    let eventoId = searchParams.get('eventoId');

    // Strict multi-tenancy: Non-master users can ONLY view clients of their own event
    if (session && session.user && session.user.role !== 'MASTER') {
      eventoId = session.user.eventoId;
      if (!eventoId) {
        return NextResponse.json([]);
      }
    }

    if (!eventoId) {
      return NextResponse.json({ error: 'eventoId é obrigatório' }, { status: 400 });
    }

    const cartoes = await prisma.cartao.findMany({
      where: { eventoId },
      include: {
        cliente: true,
        movimentacoes: {
          where: { tipo: "RECARGA" },
          orderBy: { criadaEm: "asc" },
          take: 1,
          include: {
            operador: {
              select: { nome: true, role: true }
            }
          }
        }
      },
      orderBy: { criadoEm: 'desc' },
    });

    const totalCadastrados = await prisma.cartao.count({
      where: { eventoId }
    });

    let filtered = cartoes.map(c => {
      const recargaInicial = c.movimentacoes?.[0];
      const operador = recargaInicial?.operador;
      return {
        ...c,
        cadastradoPor: c.cliente?.criadoPorNome || (operador ? `${operador.nome} (${operador.role})` : "Sistema / Outro")
      };
    });

    if (q.trim()) {
      const queryNorm = normalizarTexto(q);
      const queryDigits = normalizarDigitos(q);
      filtered = filtered.filter(c => {
        const nomeMatch = contemTexto(c.cliente?.nome, queryNorm);
        const cpfMatch = queryDigits && c.cliente?.cpf ? normalizarDigitos(c.cliente.cpf).includes(queryDigits) : false;
        const celularMatch = queryDigits && c.cliente?.celular ? normalizarDigitos(c.cliente.celular).includes(queryDigits) : false;
        const codigoMatch = contemTexto(c.codigo, queryNorm);
        return nomeMatch || cpfMatch || celularMatch || codigoMatch;
      });
    }

    const response = NextResponse.json(filtered);
    response.headers.set('X-Total-Count', totalCadastrados.toString());
    return response;
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// POST — cadastrar novo cliente E emitir cartão com recarga
//        OU recarregar cartão existente (cartaoExistente = codigo)
//        GARANTE NÃO GERAR CARTÃO REPETIDO
export async function POST(req) {
  try {
    const session = await getServerSession(authOptions);
    const body = await req.json();
    let { nome, cpf, celular, email, eventoId, valorRecarga, pagamentos, cartaoExistente } = body;

    if (session && session.user && session.user.role !== 'MASTER') {
      eventoId = session.user.eventoId;
    }

    if (!eventoId) {
      return NextResponse.json({ error: 'eventoId é obrigatório' }, { status: 400 });
    }

    const evento = await prisma.evento.findUnique({ where: { id: eventoId } });
    if (!evento) return NextResponse.json({ error: 'Evento não encontrado' }, { status: 404 });

    const taxaPct = evento?.taxaMasterPercent || 0;
    const valorFloat = parseFloat(valorRecarga) || 0;
    const valorTaxaMaster = (valorFloat * taxaPct) / 100;
    const descricaoPag = pagamentos?.map(p => p.metodo).join(', ') || 'Recarga';

    const primeiroGatewayId = pagamentos?.find(p => p.gatewayId)?.gatewayId
      ? String(pagamentos.find(p => p.gatewayId).gatewayId).trim()
      : null;

    // ── 1. Recarga explícita em cartão existente informado no frontend ──
    if (cartaoExistente) {
      const cartao = await prisma.cartao.findUnique({ 
        where: { codigo: cartaoExistente.toUpperCase().trim() },
        include: { cliente: true }
      });
      if (!cartao) return NextResponse.json({ error: 'Cartão não encontrado' }, { status: 404 });
      if (cartao.status === 'CANCELADO') {
        return NextResponse.json({ error: 'Este cartão foi cancelado/excluído.' }, { status: 400 });
      }

      // Blindagem anti-duplicidade de transações online
      if (primeiroGatewayId) {
        const movJaCreditada = await prisma.movimentacao.findFirst({
          where: { gatewayId: primeiroGatewayId },
        });
        if (movJaCreditada) {
          const cartaoAtual = await prisma.cartao.findUnique({ where: { id: cartao.id } });
          return NextResponse.json({ cartao: cartaoAtual, codigo: cartaoExistente, jaProcessado: true });
        }
      }

      const [cartaoAtualizado] = await prisma.$transaction([
        prisma.cartao.update({
          where: { id: cartao.id },
          data: { saldo: { increment: valorFloat } },
          include: { cliente: true },
        }),
        prisma.movimentacao.create({
          data: {
            tipo: 'RECARGA',
            valor: valorFloat,
            descricao: `Recarga — ${descricaoPag}`,
            cartaoId: cartao.id,
            operadorId: session?.user?.id,
            operadorNome: session?.user?.nome,
            gatewayId: primeiroGatewayId,
            gatewayStatus: primeiroGatewayId ? 'CONFIRMADO' : null,
            valorTaxaMaster,
          },
        }),
      ]);

      if (session?.user?.role === 'SUPORTE_OPERACIONAL') {
        await logSupportAction({
          session,
          eventoId: cartao.eventoId,
          acao: 'RECARGA_CLIENTE',
          detalhes: `Recarga de R$ ${valorFloat.toFixed(2)} no cartão ${cartao.codigo} (${cartao.cliente?.nome})`,
          valor: valorFloat,
        });
      }

      return NextResponse.json({ cartao: cartaoAtualizado, codigo: cartaoExistente });
    }

    // ── 2. Fluxo Anti-Duplicação inteligente ──
    const cleanCpf = cpf ? cpf.replace(/\D/g, '') : null;
    const cleanCelular = celular ? celular.replace(/\D/g, '') : null;
    const cleanNome = (nome || '').trim();

    // Busca cliente existente por CPF, Celular ou Nome no Evento
    let cliente = null;
    if (cleanCpf && cleanCpf.length === 11) {
      cliente = await prisma.cliente.findFirst({ where: { cpf: cleanCpf } });
    }
    if (!cliente && cleanCelular && cleanCelular.length >= 10) {
      cliente = await prisma.cliente.findFirst({ where: { celular: cleanCelular } });
    }
    if (!cliente && cleanNome) {
      // Procura se já tem cliente com mesmo nome (insensível a acentos) neste evento
      const cartoesEvento = await prisma.cartao.findMany({
        where: { eventoId },
        include: { cliente: true }
      });
      const cartaoMesmoNome = cartoesEvento.find(c => c.cliente?.nome && compararTextos(c.cliente.nome, cleanNome));
      if (cartaoMesmoNome?.cliente) {
        cliente = cartaoMesmoNome.cliente;
      }
    }

    // Se achou o cliente, atualiza dados que estavam em branco
    if (cliente) {
      const updates = {};
      if (cleanCpf && !cliente.cpf) updates.cpf = cleanCpf;
      if (cleanCelular && !cliente.celular) updates.celular = cleanCelular;
      if (email && !cliente.email) updates.email = email;
      if (cleanNome && cliente.nome !== cleanNome) updates.nome = cleanNome;

      if (Object.keys(updates).length > 0) {
        cliente = await prisma.cliente.update({
          where: { id: cliente.id },
          data: updates,
        });
      }
    } else {
      // Cria cliente somente se ele realmente não existe
      cliente = await prisma.cliente.create({ 
        data: { 
          nome: cleanNome, 
          cpf: cleanCpf, 
          celular: cleanCelular, 
          email,
          criadoPorId: session?.user?.id,
          criadoPorNome: session?.user?.nome
        } 
      });
    }

    // VERIFICAÇÃO CRÍTICA: O cliente já possui cartão neste evento?
    const cartaoExistenteNoDB = await prisma.cartao.findFirst({
      where: { clienteId: cliente.id, eventoId },
      include: { cliente: true }
    });

    if (cartaoExistenteNoDB) {
      if (cartaoExistenteNoDB.status === 'CANCELADO') {
        // Reativa cartão se recadastrado
        await prisma.cartao.update({
          where: { id: cartaoExistenteNoDB.id },
          data: { status: 'ATIVO' }
        });
        cartaoExistenteNoDB.status = 'ATIVO';
      }

      // PROTEÇÃO ATIVA: NÃO GERA CARTÃO REPETIDO!
      // Se houver transação online já creditada
      if (primeiroGatewayId) {
        const movJaCreditada = await prisma.movimentacao.findFirst({
          where: { gatewayId: primeiroGatewayId },
        });
        if (movJaCreditada) {
          const cartaoAtual = await prisma.cartao.findUnique({ where: { id: cartaoExistenteNoDB.id } });
          return NextResponse.json({ cartao: cartaoAtual, codigo: cartaoExistenteNoDB.codigo, jaProcessado: true });
        }
      }

      // Se tiver valor de recarga, credita no cartão existente
      if (valorFloat > 0) {
        const [cartaoAtualizado] = await prisma.$transaction([
          prisma.cartao.update({
            where: { id: cartaoExistenteNoDB.id },
            data: { saldo: { increment: valorFloat } },
            include: { cliente: true },
          }),
          prisma.movimentacao.create({
            data: {
              tipo: 'RECARGA',
              valor: valorFloat,
              descricao: `Recarga — ${descricaoPag}`,
              cartaoId: cartaoExistenteNoDB.id,
              operadorId: session?.user?.id,
              operadorNome: session?.user?.nome,
              gatewayId: primeiroGatewayId,
              gatewayStatus: primeiroGatewayId ? 'CONFIRMADO' : null,
              valorTaxaMaster,
            },
          }),
        ]);

        if (session?.user?.role === 'SUPORTE_OPERACIONAL') {
          await logSupportAction({
            session,
            eventoId,
            acao: 'RECARGA_CLIENTE',
            detalhes: `Recarga de R$ ${valorFloat.toFixed(2)} no cartão existente ${cartaoAtualizado.codigo} (${cartaoAtualizado.cliente?.nome})`,
            valor: valorFloat,
          });
        }

        return NextResponse.json({
          cartao: cartaoAtualizado,
          codigo: cartaoAtualizado.codigo,
          reloaded: true,
          aviso: `Cliente já possuía o cartão ${cartaoAtualizado.codigo}. O saldo foi adicionado diretamente a ele para não duplicar cartões.`
        }, { status: 200 });
      }

      return NextResponse.json({
        cartao: cartaoExistenteNoDB,
        codigo: cartaoExistenteNoDB.codigo,
        reloaded: false,
        aviso: `Cliente já possui o cartão ${cartaoExistenteNoDB.codigo} neste evento.`
      }, { status: 200 });
    }

    // ── 3. Cliente novo sem cartão: Gera código único e cria o cartão ──
    const codigo = 'LM' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).substring(2, 5).toUpperCase();

    const cartao = await prisma.cartao.create({
      data: {
        codigo,
        saldo: valorFloat,
        clienteId: cliente.id,
        eventoId,
        movimentacoes: {
          create: {
            tipo: 'RECARGA',
            valor: valorFloat,
            descricao: `Recarga inicial — ${descricaoPag}`,
            operadorId: session?.user?.id,
            operadorNome: session?.user?.nome,
            gatewayId: primeiroGatewayId,
            gatewayStatus: primeiroGatewayId ? 'CONFIRMADO' : null,
            valorTaxaMaster,
          },
        },
      },
      include: { cliente: true },
    });

    if (session?.user?.role === 'SUPORTE_OPERACIONAL') {
      await logSupportAction({
        session,
        eventoId,
        acao: 'CRIAR_CLIENTE_CARTAO',
        detalhes: `Cadastro do cliente ${cliente.nome} (Cartão ${cartao.codigo}) com recarga de R$ ${valorFloat.toFixed(2)}`,
        valor: valorFloat,
      });
    }

    // Disparo automático de SMS com link direto do cartão
    if (cliente?.celular) {
      enviarSmsCartao({
        celular: cliente.celular,
        nomeCliente: cliente.nome,
        codigoCartao: codigo,
        hostUrl: req.headers.get('origin')
      }).catch(err => console.error('[API Clientes] Falha ao disparar SMS:', err));
    }

    return NextResponse.json({ cartao, codigo }, { status: 201 });
  } catch (e) {
    console.error('[API Clientes] Erro:', e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}


// PATCH — Edição de dados do cliente (Correção de erros de digitação)
// Apenas Master, Organizador e Suporte Operacional
export async function PATCH(req) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    const { role, eventoId: sessionEventoId } = session.user;
    if (!['MASTER', 'ORGANIZADOR', 'SUPORTE_OPERACIONAL', 'CLIENTE', 'SUPORTE'].includes(role)) {
      return NextResponse.json({ error: 'Apenas Master, Organizador e Suporte Operacional podem editar dados de clientes.' }, { status: 403 });
    }

    const body = await req.json();
    const { clienteId, nome, cpf, celular, email } = body;

    if (!clienteId) {
      return NextResponse.json({ error: 'ID do cliente é obrigatório.' }, { status: 400 });
    }

    const clienteExistente = await prisma.cliente.findUnique({
      where: { id: clienteId },
      include: {
        cartoes: {
          select: { eventoId: true, codigo: true }
        }
      }
    });

    if (!clienteExistente) {
      return NextResponse.json({ error: 'Cliente não encontrado.' }, { status: 404 });
    }

    // Se for Organizador ou Suporte, valida se o cliente possui cartão no evento da sessão
    if (role !== 'MASTER') {
      const pertenceAoEvento = clienteExistente.cartoes.some(c => c.eventoId === sessionEventoId);
      if (!pertenceAoEvento) {
        return NextResponse.json({ error: 'Acesso negado: este cliente não pertence ao seu evento.' }, { status: 403 });
      }
    }

    const cleanCpf = cpf ? cpf.replace(/\D/g, '') : null;
    const cleanCelular = celular ? celular.replace(/\D/g, '') : null;
    const cleanNome = (nome || '').trim();
    const cleanEmail = email ? email.trim().toLowerCase() : null;

    if (!cleanNome) {
      return NextResponse.json({ error: 'Nome do cliente não pode ficar em branco.' }, { status: 400 });
    }

    // Checar duplicidade de CPF com outro cliente se foi alterado
    if (cleanCpf && cleanCpf !== clienteExistente.cpf) {
      const cpfEmUso = await prisma.cliente.findFirst({
        where: { cpf: cleanCpf, id: { not: clienteId } }
      });
      if (cpfEmUso) {
        return NextResponse.json({ error: `Este CPF já está cadastrado para o cliente "${cpfEmUso.nome}".` }, { status: 400 });
      }
    }

    const clienteAtualizado = await prisma.cliente.update({
      where: { id: clienteId },
      data: {
        nome: cleanNome,
        cpf: cleanCpf,
        celular: cleanCelular,
        email: cleanEmail,
      }
    });

    if (role === 'SUPORTE_OPERACIONAL') {
      await logSupportAction({
        session,
        eventoId: sessionEventoId,
        acao: 'EDITAR_CLIENTE',
        detalhes: `Editou dados do cliente ${cleanNome} (CPF: ${cleanCpf || '—'}, Tel: ${cleanCelular || '—'})`,
      });
    }

    return NextResponse.json({ success: true, cliente: clienteAtualizado });
  } catch (e) {
    console.error('[API Clientes PATCH] Erro:', e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
