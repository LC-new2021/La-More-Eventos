import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';

const DEFAULT_TEXTO_AVISO_SALDO = 'O saldo não será devolvido, o mesmo deverá ser consumido até o final da festa ou ficará para doação.';

function extractAvisoSaldo(evento) {
  let exibirAvisoSaldo = true;
  let textoAvisoSaldo = DEFAULT_TEXTO_AVISO_SALDO;
  if (evento?.pagbankKey) {
    try {
      const parsed = JSON.parse(evento.pagbankKey);
      if (parsed && typeof parsed === 'object') {
        if (parsed.exibirAvisoSaldo !== undefined) exibirAvisoSaldo = Boolean(parsed.exibirAvisoSaldo);
        if (typeof parsed.textoAvisoSaldo === 'string') textoAvisoSaldo = parsed.textoAvisoSaldo;
      }
    } catch {}
  }
  return { exibirAvisoSaldo, textoAvisoSaldo };
}

function parseEventDate(dateStr) {
  if (!dateStr) return new Date();
  const str = String(dateStr).trim();
  const datePart = str.split('T')[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return new Date(`${datePart}T12:00:00.000Z`);
  }
  return new Date(str);
}

export async function GET(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    const resolvedParams = await params;
    const id = resolvedParams?.id || params?.id;
    const evento = await prisma.evento.findUnique({
      where: { id }
    });
    if (!evento) return NextResponse.json({ error: 'Evento não encontrado' }, { status: 404 });

    // Se o usuário logado for MASTER ou ORGANIZADOR, envia os tokens confidenciais
    const isAuthorized = session && ['MASTER', 'ORGANIZADOR'].includes(session.user.role);
    const aviso = extractAvisoSaldo(evento);

    const safeResponse = {
      ...evento,
      ...aviso,
      gatewayActive: evento.gatewayActive || "NENHUM"
    };

    if (!isAuthorized) {
      delete safeResponse.asaasToken;
      delete safeResponse.asaasUrl;
      delete safeResponse.pagbankToken;
      delete safeResponse.pagbankKey;
      delete safeResponse.stoneToken;
      delete safeResponse.mercadoPagoAccessToken;
      delete safeResponse.mercadoPagoRefreshToken;
    }

    return NextResponse.json(safeResponse);
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function PATCH(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !['MASTER', 'ORGANIZADOR'].includes(session.user.role)) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });
    }

    const resolvedParams = await params;
    const id = resolvedParams?.id || params?.id;
    const body = await req.json();

    // Se for organizador, verificar se este é o evento dele
    if (session.user.role === 'ORGANIZADOR' && session.user.eventoId !== id) {
      return NextResponse.json({ error: 'Acesso negado' }, { status: 403 });
    }

    const updateData = {};
    if (body.nome) updateData.nome = body.nome;
    if (body.status) updateData.status = body.status;
    if (body.local) updateData.local = body.local;
    if (body.data) updateData.data = parseEventDate(body.data);
    if (body.metodosPagamentoJson !== undefined) {
      updateData.metodosPagamentoJson = body.metodosPagamentoJson;
    }
    if (body.bilheteriaEventoId !== undefined) {
      updateData.bilheteriaEventoId = body.bilheteriaEventoId || null;
    }

    // Configurações do Gateway — EXCLUSIVAS DO ACESSO MASTER
    if (session.user.role === 'MASTER') {
      if (body.taxaMasterPercent !== undefined && body.taxaMasterPercent !== null && body.taxaMasterPercent !== '') {
        const parsedTaxa = parseFloat(String(body.taxaMasterPercent).replace(',', '.'));
        if (Number.isNaN(parsedTaxa) || parsedTaxa < 0) {
          return NextResponse.json({ error: 'Percentual da taxa Master inválido.' }, { status: 400 });
        }
        updateData.taxaMasterPercent = parsedTaxa;
      }
      if (body.gatewayActive !== undefined) {
        updateData.gatewayActive = body.gatewayActive;
        if (body.gatewayActive === 'NENHUM') {
          updateData.chavePix = null;
          updateData.titularPix = null;
          updateData.asaasToken = null;
          updateData.asaasUrl = null;
          updateData.pagbankToken = null;
          updateData.stoneToken = null;
          updateData.mercadoPagoPublicKey = null;
          updateData.mercadoPagoAccessToken = null;
          updateData.mercadoPagoRefreshToken = null;
          updateData.mercadoPagoUserId = null;
        }
      }
      if (body.gatewayActive !== 'NENHUM') {
        if (body.chavePix !== undefined) updateData.chavePix = body.chavePix || null;
        if (body.tipoChavePix !== undefined) updateData.tipoChavePix = body.tipoChavePix || 'CPF';
        if (body.titularPix !== undefined) updateData.titularPix = body.titularPix || null;
        if (body.cidadePix !== undefined) updateData.cidadePix = body.cidadePix || 'BRASILIA';
        if (body.asaasToken !== undefined) updateData.asaasToken = body.asaasToken;
        if (body.asaasUrl !== undefined) updateData.asaasUrl = body.asaasUrl;
        if (body.pagbankToken !== undefined) updateData.pagbankToken = body.pagbankToken;
        if (body.stoneToken !== undefined) updateData.stoneToken = body.stoneToken;
        if (body.mercadoPagoPublicKey !== undefined) updateData.mercadoPagoPublicKey = body.mercadoPagoPublicKey;
        if (body.mercadoPagoAccessToken !== undefined) updateData.mercadoPagoAccessToken = body.mercadoPagoAccessToken;
        if (body.mercadoPagoRefreshToken !== undefined) updateData.mercadoPagoRefreshToken = body.mercadoPagoRefreshToken;
        if (body.mercadoPagoUserId !== undefined) updateData.mercadoPagoUserId = body.mercadoPagoUserId;
      }
      if (body.permiteDevolucao !== undefined) updateData.permiteDevolucao = body.permiteDevolucao;
      if (body.permitirEdicaoGateway !== undefined) updateData.permitirEdicaoGateway = body.permitirEdicaoGateway;
      if (body.exibirAvisoSaldo !== undefined || body.textoAvisoSaldo !== undefined) {
        updateData.pagbankKey = JSON.stringify({
          exibirAvisoSaldo: body.exibirAvisoSaldo !== undefined ? Boolean(body.exibirAvisoSaldo) : true,
          textoAvisoSaldo: body.textoAvisoSaldo !== undefined ? body.textoAvisoSaldo : DEFAULT_TEXTO_AVISO_SALDO,
        });
      }
      if (body.modoOperacao !== undefined) updateData.modoOperacao = body.modoOperacao;
    }

    const evento = await prisma.evento.update({
      where: { id },
      data: updateData,
    });
    return NextResponse.json({ ...evento, ...extractAvisoSaldo(evento) });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function PUT(req, ctx) {
  return PATCH(req, ctx);
}

export async function DELETE(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== 'MASTER') {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });
    }

    const resolvedParams = await params;
    const id = resolvedParams?.id || params?.id;

    // Prisma Transaction to delete everything linked to the event
    await prisma.$transaction([
      prisma.movimentacao.deleteMany({ where: { cartao: { eventoId: id } } }),
      prisma.solicitacaoDevolucao.deleteMany({ where: { eventoId: id } }),
      prisma.cartao.deleteMany({ where: { eventoId: id } }),
      prisma.produto.deleteMany({ where: { eventoId: id } }),
      prisma.usuario.updateMany({ where: { eventoId: id }, data: { eventoId: null, ativo: false } }),
      prisma.evento.delete({ where: { id } })
    ]);

    return NextResponse.json({ success: true });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
