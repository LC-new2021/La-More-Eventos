import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { logSupportAction } from '@/lib/audit';

export async function GET(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    const resolvedParams = await params;
    const id = resolvedParams?.id || params?.id;
    const targetUser = await prisma.usuario.findUnique({ where: { id } });
    if (!targetUser) {
      return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 });
    }

    if (session.user.role !== 'MASTER' && targetUser.id !== session.user.id) {
      if (['ORGANIZADOR', 'ORG', 'SUPORTE_OPERACIONAL', 'CLIENTE', 'SUPORTE'].includes(session.user.role)) {
        if (session.user.eventoId && targetUser.eventoId !== session.user.eventoId) {
          return NextResponse.json({ error: 'Acesso negado' }, { status: 403 });
        }
      } else {
        return NextResponse.json({ error: 'Acesso negado' }, { status: 403 });
      }
    }

    const { senha, ...safeUsuario } = targetUser;
    return NextResponse.json(safeUsuario);
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function PATCH(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    const resolvedParams = await params;
    const id = resolvedParams?.id || params?.id;
    const body = await req.json();
    const { nome, email, senha, role, ativo, eventoId, razaoSocial, cnpj, ie, endereco, telefone, gatewayActive, asaasToken, asaasUrl, pagbankToken, pagbankKey, stoneToken } = body;

    // Fetch the target user to verify they belong to the same event
    const targetUser = await prisma.usuario.findUnique({ where: { id } });
    if (!targetUser) {
      return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 });
    }

    const isOrgOrSupport = ['ORGANIZADOR', 'ORG', 'SUPORTE_OPERACIONAL', 'CLIENTE', 'SUPORTE'].includes(session.user.role);

    if (isOrgOrSupport) {
      if (targetUser.id === session.user.id) {
        if (ativo === false) {
          return NextResponse.json({ error: 'Por segurança, você não pode desativar a sua própria conta logada.' }, { status: 400 });
        }
        // Can edit self, but cannot change own role or eventId
        if (role && role !== session.user.role) {
          return NextResponse.json({ error: 'Função não permitida' }, { status: 403 });
        }
        if (session.user.eventoId && eventoId && eventoId !== session.user.eventoId) {
          return NextResponse.json({ error: 'Não autorizado a alterar o evento' }, { status: 403 });
        }
      } else {
        // Editing other users
        if (targetUser.role === 'MASTER') {
          return NextResponse.json({ error: 'Apenas um Master pode gerenciar contas Master.' }, { status: 403 });
        }
        if (session.user.eventoId && targetUser.eventoId !== session.user.eventoId) {
          return NextResponse.json({ error: 'Acesso negado a este usuário' }, { status: 403 });
        }
        if (role && !['CAIXA', 'CAIXA_VOLANTE', 'OPERADOR_BAR', 'TESOURARIA', 'SUPORTE_OPERACIONAL'].includes(role)) {
          return NextResponse.json({ error: 'Função não permitida' }, { status: 403 });
        }
        if (session.user.eventoId && eventoId && eventoId !== session.user.eventoId) {
          return NextResponse.json({ error: 'Não autorizado a alterar o evento' }, { status: 403 });
        }
      }
    } else if (session.user.role !== 'MASTER') {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });
    }

    const normalizedRole =
      role === 'CLIENTE' || role === 'SUPORTE' ? 'SUPORTE_OPERACIONAL' : role;

    // Proteção anti-bloqueio do próprio Master logado e do último Master ativo
    if (targetUser.id === session.user.id) {
      if (ativo === false) {
        return NextResponse.json(
          { error: 'Por segurança, você não pode desativar o seu próprio acesso Master logado.' },
          { status: 400 }
        );
      }
      if (normalizedRole && normalizedRole !== 'MASTER' && session.user.role === 'MASTER') {
        return NextResponse.json(
          { error: 'Por segurança, você não pode remover o perfil Master da sua própria conta logada.' },
          { status: 400 }
        );
      }
    }

    if (
      targetUser.role === 'MASTER' &&
      (ativo === false || (normalizedRole && normalizedRole !== 'MASTER'))
    ) {
      const outrosMastersAtivos = await prisma.usuario.count({
        where: { role: 'MASTER', ativo: true, id: { not: id } },
      });
      if (outrosMastersAtivos === 0) {
        return NextResponse.json(
          { error: 'Operação bloqueada: o sistema precisa manter pelo menos 1 acesso Master ativo.' },
          { status: 400 }
        );
      }
    }

    const updateData = {};

    if (email) {
      const emailLower = email.trim().toLowerCase();
      const currentEmailLower = (targetUser.email || '').trim().toLowerCase();
      if (emailLower !== currentEmailLower) {
        const existing = await prisma.usuario.findUnique({ where: { email: emailLower } });
        if (existing && existing.id !== id) {
          return NextResponse.json({ error: 'Este e-mail já está sendo utilizado por outro usuário no sistema.' }, { status: 400 });
        }
        updateData.email = emailLower;
      }
    }

    const finalRole = normalizedRole || targetUser.role;

    if (nome) updateData.nome = nome.trim();
    if (normalizedRole) updateData.role = normalizedRole;
    if (ativo !== undefined) updateData.ativo = Boolean(ativo);

    if (finalRole === 'MASTER') {
      updateData.eventoId = null;
    } else if (eventoId !== undefined) {
      updateData.eventoId = eventoId ? String(eventoId).trim() || null : null;
    }

    if (senha && String(senha).trim()) {
      updateData.senha = await bcrypt.hash(String(senha).trim(), 10);
    }
    if (razaoSocial !== undefined) updateData.razaoSocial = razaoSocial;
    if (cnpj !== undefined) updateData.cnpj = cnpj;
    if (ie !== undefined) updateData.ie = ie;
    if (endereco !== undefined) updateData.endereco = endereco;
    if (telefone !== undefined) updateData.telefone = telefone;
    if (gatewayActive !== undefined) updateData.gatewayActive = gatewayActive;
    if (asaasToken !== undefined) updateData.asaasToken = asaasToken;
    if (asaasUrl !== undefined) updateData.asaasUrl = asaasUrl;
    if (pagbankToken !== undefined) updateData.pagbankToken = pagbankToken;
    if (pagbankKey !== undefined) updateData.pagbankKey = pagbankKey;
    if (stoneToken !== undefined) updateData.stoneToken = stoneToken;

    const usuario = await prisma.usuario.update({
      where: { id },
      data: updateData,
    });

    if (session.user.role === 'SUPORTE_OPERACIONAL') {
      const detalheAcao = ativo !== undefined && ativo !== targetUser.ativo
        ? `Alterou status do operador ${targetUser.nome} para ${ativo ? 'ATIVO' : 'DESATIVADO'}`
        : `Editou dados do operador ${targetUser.nome}`;
      await logSupportAction({
        session,
        eventoId: targetUser.eventoId || eventoId,
        acao: ativo !== undefined && ativo !== targetUser.ativo ? 'STATUS_OPERADOR' : 'EDITAR_OPERADOR',
        detalhes: detalheAcao,
      });
    }

    const { senha: _, ...safeUsuario } = usuario;
    return NextResponse.json(safeUsuario);
  } catch (e) {
    if (e.code === 'P2002' && e.meta?.target?.includes('email')) {
      return NextResponse.json({ error: 'Este e-mail já está sendo utilizado por outro usuário no sistema.' }, { status: 400 });
    }
    return NextResponse.json({ error: e.message || 'Erro ao atualizar usuário' }, { status: 500 });
  }
}

export async function PUT(req, ctx) {
  return PATCH(req, ctx);
}

export async function DELETE(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    const resolvedParams = await params;
    const id = resolvedParams?.id || params?.id;
    const targetUser = await prisma.usuario.findUnique({ where: { id } });
    if (!targetUser) {
      return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 });
    }

    if (['ORGANIZADOR', 'ORG', 'SUPORTE_OPERACIONAL', 'CLIENTE', 'SUPORTE'].includes(session.user.role)) {
      if (targetUser.role === 'MASTER') {
        return NextResponse.json({ error: 'Acesso negado' }, { status: 403 });
      }
      if (session.user.eventoId && targetUser.eventoId !== session.user.eventoId) {
        return NextResponse.json({ error: 'Acesso negado' }, { status: 403 });
      }
    } else if (session.user.role !== 'MASTER') {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 403 });
    }

    if (targetUser.id === session.user.id) {
      return NextResponse.json(
        { error: 'Por segurança, você não pode excluir a sua própria conta logada.' },
        { status: 400 }
      );
    }

    if (targetUser.role === 'MASTER') {
      const outrosMastersAtivos = await prisma.usuario.count({
        where: { role: 'MASTER', ativo: true, id: { not: id } },
      });
      if (outrosMastersAtivos === 0) {
        return NextResponse.json(
          { error: 'Operação bloqueada: não é permitido excluir o único acesso Master ativo do sistema.' },
          { status: 400 }
        );
      }
    }
    
    // Preserva o nome do operador no histórico das movimentações e desvincula chaves estrangeiras
    await prisma.movimentacao.updateMany({
      where: { operadorId: id },
      data: {
        operadorId: null,
        operadorNome: `${targetUser.nome} (${targetUser.role} - Excluído)`,
      },
    });

    await prisma.evento.updateMany({
      where: { organizadorId: id },
      data: { organizadorId: null },
    });

    if (session.user.role === 'SUPORTE_OPERACIONAL') {
      await logSupportAction({
        session,
        eventoId: targetUser.eventoId,
        acao: 'EXCLUIR_OPERADOR',
        detalhes: `Excluiu o operador ${targetUser.nome} (${targetUser.role})`,
      });
    }

    const usuario = await prisma.usuario.delete({
      where: { id },
    });

    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
