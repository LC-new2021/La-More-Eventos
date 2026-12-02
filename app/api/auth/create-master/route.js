import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    if (!process.env.DATABASE_URL) {
      return NextResponse.json(
        { success: false, error: 'DATABASE_URL ausente no ambiente.' },
        { status: 500 }
      );
    }

    const masterExistente = await prisma.usuario.findFirst({
      where: { role: 'MASTER' },
    });

    // Se já existe um Master cadastrado, bloqueia qualquer acesso não autenticado (impede reset público de senha!)
    if (masterExistente) {
      const session = await getServerSession(authOptions);
      if (!session || session.user?.role !== 'MASTER') {
        return NextResponse.json(
          { error: 'Acesso restrito a administradores Master autenticados.' },
          { status: 403 }
        );
      }

      return NextResponse.json({
        success: true,
        message: 'Administrador Master já está ativo e protegido.',
        user: {
          id: masterExistente.id,
          email: masterExistente.email,
          role: masterExistente.role,
          ativo: masterExistente.ativo,
        },
      });
    }

    // Criação apenas no primeiro provisionamento de banco vazio
    const hash = '$2a$10$hOTL7lhfqwNG.QZYMVHmYeeXi1sw20B04dpuqu5.j0aqZzSDUULf6';
    const usuario = await prisma.usuario.create({
      data: {
        nome: 'Diretoria Grupo La More',
        email: 'master@grupolamore.com.br',
        senha: hash,
        role: 'MASTER',
        ativo: true,
        criadoPorId: 'seed_master_grupolamore_v1',
        criadoPorNome: 'Sistema Principal',
      },
    });

    return NextResponse.json({
      success: true,
      message: 'Usuário Master inicial provisionado com sucesso!',
      user: {
        id: usuario.id,
        email: usuario.email,
        role: usuario.role,
        ativo: usuario.ativo,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
