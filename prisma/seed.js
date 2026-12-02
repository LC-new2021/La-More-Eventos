// prisma/seed.js — Prisma 5
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const INITIAL_MASTER_EMAIL = 'master@grupolamore.com.br';
const INITIAL_MASTER_HASH = '$2a$10$hOTL7lhfqwNG.QZYMVHmYeeXi1sw20B04dpuqu5.j0aqZzSDUULf6';
const MIGRATION_MARKER = 'seed_master_grupolamore_v1';

async function main() {
  console.log('\n🌱 Verificando acesso Master principal (LaMore Eventos)...\n');

  const hash = (senha) => bcrypt.hash(senha, 10);

  const masterAtual = await prisma.usuario.findUnique({
    where: { email: INITIAL_MASTER_EMAIL },
  });

  const jaSubstituiuMaster = masterAtual?.criadoPorId === MIGRATION_MARKER;
  let novoMaster;

  if (!jaSubstituiuMaster) {
    novoMaster = await prisma.usuario.upsert({
      where: { email: INITIAL_MASTER_EMAIL },
      update: {
        role: 'MASTER',
        ativo: true,
        senha: INITIAL_MASTER_HASH,
        eventoId: null,
        criadoPorId: MIGRATION_MARKER,
        criadoPorNome: 'Sistema Principal',
      },
      create: {
        nome: 'Diretoria Grupo La More',
        email: INITIAL_MASTER_EMAIL,
        senha: INITIAL_MASTER_HASH,
        role: 'MASTER',
        ativo: true,
        eventoId: null,
        criadoPorId: MIGRATION_MARKER,
        criadoPorNome: 'Sistema Principal',
      },
    });

    // Exclui o primeiro Master antigo (master@lamore.com) e qualquer Master antigo desativado, preservando histórico
    const mastersAntigos = await prisma.usuario.findMany({
      where: {
        id: { not: novoMaster.id },
        OR: [
          { email: 'master@lamore.com' },
          { email: 'admin@lamorebilheteria.com.br' },
          { role: 'MASTER', ativo: false },
        ],
      },
    });

    for (const antigo of mastersAntigos) {
      await prisma.movimentacao.updateMany({
        where: { operadorId: antigo.id },
        data: {
          operadorId: novoMaster.id,
          operadorNome: antigo.nome || 'Master Anterior',
        },
      });
      await prisma.evento.updateMany({
        where: { organizadorId: antigo.id },
        data: { organizadorId: novoMaster.id },
      });
      await prisma.usuario.delete({
        where: { id: antigo.id },
      });
      console.log('🗑️ Primeiro acesso Master antigo excluído com segurança:', antigo.email);
    }
  } else {
    // Em reinicializações futuras, mantém ativo e Master sem sobrescrever senhas alteradas pelo painel
    novoMaster = await prisma.usuario.update({
      where: { email: INITIAL_MASTER_EMAIL },
      data: {
        role: 'MASTER',
        ativo: true,
        eventoId: null,
      },
    });
  }

  console.log('✅ Master principal ativo:', novoMaster.email);

  // Só popula dados iniciais de demonstração caso o banco esteja completamente vazio de eventos
  const totalEventos = await prisma.evento.count();
  if (totalEventos === 0) {
    const evento = await prisma.evento.create({
      data: {
        id: 'evento-demo-001',
        nome: 'La More Summer Party',
        data: new Date('2026-06-15T20:00:00'),
        local: 'La More Fashion — Salão Principal',
        status: 'CONFIGURANDO',
        taxaMasterPercent: 5.0,
      },
    });

    await prisma.usuario.upsert({ where: { email: 'org@lamore.com' }, update: {}, create: { nome: 'Organizador', email: 'org@lamore.com', senha: await hash('org2026'), role: 'ORGANIZADOR', ativo: true, eventoId: evento.id } });
    await prisma.usuario.upsert({ where: { email: 'caixa@lamore.com' }, update: {}, create: { nome: 'Caixa Entrada', email: 'caixa@lamore.com', senha: await hash('caixa2026'), role: 'CAIXA', ativo: true, eventoId: evento.id } });
    await prisma.usuario.upsert({ where: { email: 'bar@lamore.com' }, update: {}, create: { nome: 'Operador Bar', email: 'bar@lamore.com', senha: await hash('bar2026'), role: 'OPERADOR_BAR', ativo: true, eventoId: evento.id } });

    const produtos = [
      { id: 'prod-01', nome: 'Heineken 600ml', preco: 18, grupo: 'Bebidas' },
      { id: 'prod-02', nome: 'Skol Beats 269ml', preco: 12, grupo: 'Bebidas' },
      { id: 'prod-03', nome: 'Água Mineral', preco: 5, grupo: 'Bebidas' },
      { id: 'prod-04', nome: 'Refrigerante Lata', preco: 7, grupo: 'Bebidas' },
      { id: 'prod-05', nome: 'Hambúrguer Artesanal', preco: 32, grupo: 'Food' },
      { id: 'prod-06', nome: 'Batata Frita', preco: 22, grupo: 'Food' },
      { id: 'prod-07', nome: 'Porção de Frango', preco: 28, grupo: 'Food' },
    ];
    for (const p of produtos) {
      await prisma.produto.upsert({ where: { id: p.id }, update: {}, create: { ...p, ativo: true, eventoId: evento.id } });
    }
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
