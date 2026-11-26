import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import prisma from '@/lib/prisma';

export async function POST(req) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user?.role !== 'MASTER') {
      return NextResponse.json(
        { error: 'Acesso negado. Apenas o Master pode zerar saldos em massa.' },
        { status: 403 }
      );
    }

    const { eventoId, motivo } = await req.json();
    if (!eventoId) {
      return NextResponse.json({ error: 'ID do evento é obrigatório.' }, { status: 400 });
    }

    const evento = await prisma.evento.findUnique({
      where: { id: eventoId },
      select: { id: true, nome: true },
    });
    if (!evento) {
      return NextResponse.json({ error: 'Evento não encontrado.' }, { status: 404 });
    }

    const cartoesComSaldo = await prisma.cartao.findMany({
      where: { eventoId, saldo: { gt: 0 } },
      select: { id: true, codigo: true, saldo: true },
    });

    if (cartoesComSaldo.length === 0) {
      return NextResponse.json({
        ok: true,
        cartoesZerados: 0,
        valorTotalZerado: 0,
        message: 'Nenhum cartão deste evento possui saldo em aberto para zerar.',
      });
    }

    const valorTotalZerado = cartoesComSaldo.reduce((acc, c) => acc + Number(c.saldo || 0), 0);
    const descricao = (motivo || '').trim() || `Limpeza Geral de Saldo (Master: ${session.user.nome || 'Admin'})`;
    const operadorNome = session.user.nome || 'Master La More';

    await prisma.$transaction(async (tx) => {
      await tx.movimentacao.createMany({
        data: cartoesComSaldo.map((c) => ({
          tipo: 'ESTORNO',
          valor: Number(c.saldo),
          descricao,
          cartaoId: c.id,
          operadorId: session.user.id,
          operadorNome,
        })),
      });

      await tx.solicitacaoDevolucao.createMany({
        data: cartoesComSaldo.map((c) => ({
          eventoId,
          cartaoId: c.id,
          chavePix: 'Limpeza Geral de Saldo (Master)',
          valor: Number(c.saldo),
          status: 'CONCLUIDA',
        })),
      });

      await tx.cartao.updateMany({
        where: { eventoId, saldo: { gt: 0 } },
        data: { saldo: 0 },
      });
    });

    return NextResponse.json({
      ok: true,
      cartoesZerados: cartoesComSaldo.length,
      valorTotalZerado,
      message: `Limpeza geral concluída no evento "${evento.nome}": ${cartoesComSaldo.length} cartões zerados (Total: R$ ${valorTotalZerado.toFixed(2).replace('.', ',')}).`,
    });
  } catch (error) {
    console.error('Erro ao zerar saldos em massa:', error);
    return NextResponse.json({ error: error.message || 'Erro interno ao zerar saldos.' }, { status: 500 });
  }
}
