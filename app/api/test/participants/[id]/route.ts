import { NextResponse } from 'next/server';
import type { RunStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED: RunStatus[] = ['COMPLETED', 'TIMEOUT', 'FAILED'];

/**
 * PATCH /api/test/participants/[id]
 * Фиксирует финальный статус участника (закончил / вышло время / ошибка).
 * body: { status: 'COMPLETED' | 'TIMEOUT' | 'FAILED', errorMessage?: string }
 */
export async function PATCH(
  request: Request,
  ctx: RouteContext<'/api/test/participants/[id]'>
) {
  const { id } = await ctx.params;
  const participantId = Number(id);

  if (!Number.isInteger(participantId) || participantId <= 0) {
    return NextResponse.json(
      { error: 'Invalid participant id' },
      { status: 400 }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const status: RunStatus = ALLOWED.includes(body.status)
      ? body.status
      : 'COMPLETED';

    const participant = await prisma.aiParticipant.update({
      where: { id: participantId },
      data: {
        status,
        finishedAt: new Date(),
        ...(typeof body.errorMessage === 'string'
          ? { errorMessage: body.errorMessage.slice(0, 1000) }
          : {}),
      },
      select: {
        id: true,
        status: true,
        answeredCount: true,
        correctCount: true,
        score: true,
        errorMessage: true,
      },
    });

    return NextResponse.json({ participant });
  } catch (error) {
    console.error('Error updating participant:', error);
    return NextResponse.json(
      {
        error: 'Failed to update participant',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
