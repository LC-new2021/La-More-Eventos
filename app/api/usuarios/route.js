import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { logSupportAction } from '@/lib/audit';

export async function GET(req) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const role = searchParams.get('role');
    let eventoId = searchParams.get('eventoId');

    // Enforce scoping for ORGANIZADOR and SUPORTE_OPERACIONAL
    if (['ORGANIZADOR', 'ORG', 'SUPORTE_OPERACIONAL', 'CLIENTE', 'SUPORTE'].includes(session.user.role)) {
      eventoId = session.user.eventoId;
      if (!eventoId) return NextResponse.json([]);
    } else if (session.user.role !== 'MASTER') {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });
    }

    const usuarios = await prisma.usuario.findMany({
      where: {
        ...(role && { role }),
        ...(eventoId && { eventoId }),
      },
      include: {
        evento: { select: { nome: true } }
      },
      orderBy: { criadoEm: 'desc' },
    });

    const safeUsuarios = usuarios.map(u => {
      const { senha, ...rest } = u;
      return rest;
    });

    return NextResponse.json(safeUsuarios);
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    const body = await req.json();
    let { nome, email, senha, role, eventoId, razaoSocial, cnpj, ie, endereco, telefone, gatewayActive, asaasToken, asaasUrl, pagbankToken, pagbankKey, stoneToken } = body;

    if (!nome || !email || !senha || !role) {
      return NextResponse.json({ error: 'Dados incompletos' }, { status: 400 });
    }

    email = email.trim().toLowerCase();
    nome = nome.trim();
    if (role === 'CLIENTE' || role === 'SUPORTE') role = 'SUPORTE_OPERACIONAL';

    // Enforce scoping for ORGANIZADOR and SUPORTE_OPERACIONAL:
    // Vincula AUTOMATICAMENTE ao evento ao qual ele pertence!
    if (['ORGANIZADOR', 'ORG', 'SUPORTE_OPERACIONAL', 'CLIENTE', 'SUPORTE'].includes(session.user.role)) {
      eventoId = session.user.eventoId || eventoId;
      // Organizers and support can create POS/Caixa, Bar, Tesouraria, and Support operators
      if (!['CAIXA', 'CAIXA_VOLANTE', 'OPERADOR_BAR', 'TESOURARIA', 'SUPORTE_OPERACIONAL'].includes(role)) {
        return NextResponse.json({ error: 'Função não permitida para este perfil' }, { status: 403 });
      }
    } else if (session.user.role !== 'MASTER') {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });
    }

    eventoId = role === 'MASTER' ? null : (eventoId ? String(eventoId).trim() || null : null);

    // Se o usuário a ser criado não for MASTER e não tiver eventoId definido:
    if (role !== 'MASTER' && !eventoId) {
      // Auto-vincula ao primeiro evento ativo caso exista
      const ultimoEvento = await prisma.evento.findFirst({
        where: { status: { not: 'FINALIZADO' } },
        orderBy: { criadoEm: 'desc' },
      });
      if (ultimoEvento) {
        eventoId = ultimoEvento.id;
      } else if (session.user.role !== 'MASTER') {
        return NextResponse.json({ error: 'É obrigatório selecionar o evento ao qual este usuário pertence.' }, { status: 400 });
      }
    }

    const existing = await prisma.usuario.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: 'Este e-mail já está sendo utilizado por outro usuário no sistema.' }, { status: 400 });
    }

    const hashedPassword = await bcrypt.hash(senha.trim(), 10);

    const usuario = await prisma.usuario.create({
      data: {
        nome,
        email,
        senha: hashedPassword,
        role,
        ativo: true,
        ...(eventoId && { eventoId }),
        razaoSocial,
        cnpj,
        ie,
        endereco,
        telefone,
        gatewayActive,
        asaasToken,
        asaasUrl,
        pagbankToken,
        pagbankKey,
        stoneToken,
        criadoPorId: session?.user?.id,
        criadoPorNome: session?.user?.nome,
      },
    });

    if (session?.user?.role === 'SUPORTE_OPERACIONAL') {
      await logSupportAction({
        session,
        eventoId,
        acao: 'CRIAR_OPERADOR',
        detalhes: `Criou operador ${usuario.nome} (${usuario.role})`,
      });
    }

    const { senha: _, ...safeUsuario } = usuario;
    return NextResponse.json(safeUsuario, { status: 201 });
  } catch (e) {
    if (e.code === 'P2002' && e.meta?.target?.includes('email')) {
      return NextResponse.json({ error: 'Este e-mail já está sendo utilizado por outro usuário no sistema.' }, { status: 400 });
    }
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
