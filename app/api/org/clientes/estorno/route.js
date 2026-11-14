import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import prisma from '@/lib/prisma';

export async function POST(req) {
  try {
    const session = await getServerSession(authOptions);

    if (!session || !session.user || !['MASTER', 'ORGANIZADOR'].includes(session.user.role)) {
      return NextResponse.json({ error: 'Não autorizado. Apenas Master e Organizador podem realizar estorno ou ajuste de saldo.' }, { status: 401 });
    }

    const { codigo, valor, motivo } = await req.json();

    if (!codigo) {
      return NextResponse.json({ error: 'Código do cartão é obrigatório.' }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const cartao = await tx.cartao.findUnique({
        where: { codigo: codigo.toUpperCase() },
        include: { cliente: true }
      });

      if (!cartao) throw new Error('Cartão não encontrado.');
      if (cartao.saldo <= 0) throw new Error('O cartão não possui saldo para ser devolvido.');

      // Se for Organizador, valida se o cartão é do seu evento
      if (session.user.role !== 'MASTER' && cartao.eventoId !== session.user.eventoId) {
        throw new Error('Acesso negado: este cartão pertence a outro evento.');
      }

      let valorEstorno = cartao.saldo;
      let ehEstornoParcial = false;

      if (valor !== undefined && valor !== null && valor !== '') {
        const valorNum = parseFloat(valor);
        if (isNaN(valorNum) || valorNum <= 0) {
          throw new Error('Valor de ajuste/estorno inválido.');
        }
        if (valorNum > cartao.saldo) {
          throw new Error(`O valor a estornar (R$ ${valorNum.toFixed(2)}) não pode ser maior que o saldo atual do cliente (R$ ${cartao.saldo.toFixed(2)}).`);
        }
        valorEstorno = valorNum;
        ehEstornoParcial = true;
      }

      const novoSaldo = parseFloat((cartao.saldo - valorEstorno).toFixed(2));

      const updatedCartao = await tx.cartao.update({
        where: { id: cartao.id },
        data: { saldo: novoSaldo }
      });

      const descricaoMov = ehEstornoParcial
        ? `Ajuste / Estorno Parcial — ${motivo ? motivo.trim() : 'Correção Manual de Saldo'}`
        : 'Devolução Integral de Saldo (Zerar Cartão)';

      const mov = await tx.movimentacao.create({
        data: {
          tipo: 'ESTORNO',
          valor: valorEstorno,
          descricao: `${descricaoMov} (por ${session.user.nome || session.user.role})`,
          cartaoId: cartao.id,
          operadorId: session.user.id,
          operadorNome: session.user.nome || (session.user.role === 'MASTER' ? 'Master Admin' : 'Organizador'),
        }
      });

      const solicitacao = await tx.solicitacaoDevolucao.create({
        data: {
          eventoId: cartao.eventoId,
          cartaoId: cartao.id,
          chavePix: ehEstornoParcial ? `Ajuste Parcial (${session.user.role})` : `Devolução Total (${session.user.role})`,
          valor: valorEstorno,
          status: 'CONCLUIDA'
        }
      });

      return { updatedCartao, mov, solicitacao, valorEstorno, novoSaldo, ehEstornoParcial };
    });

    return NextResponse.json({ 
      success: true, 
      valorEstornado: result.valorEstorno, 
      novoSaldo: result.novoSaldo,
      ehEstornoParcial: result.ehEstornoParcial
    });

  } catch (error) {
    console.error('Erro no estorno direto:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
