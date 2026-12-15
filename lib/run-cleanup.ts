import type { RunStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';

// ============================================================
// Уборка брошенных прогонов: закрыли вкладку, пропал интернет и т.п.
// В истории остаются только прогоны, где ИИ реально отвечали.
// ============================================================

/** Сколько ждать после дедлайна предмета, прежде чем считать его брошенным */
const GRACE_MS = 5 * 60 * 1000;
/** Сколько ждать между предметами, прежде чем закрыть прогон как прерванный */
const IDLE_BETWEEN_SUBJECTS_MS = 30 * 60 * 1000;

const ACTIVE_STATUSES: RunStatus[] = ['RUNNING', 'PENDING'];

export interface CleanupResult {
  deletedRuns: number;
  deletedSessions: number;
  closedRuns: number;
}

/**
 * Для неактивных прогонов:
 * - удаляет предметы, в которых нет ни одного ответа без ошибки;
 * - удаляет прогон целиком, если в нем не осталось предметов;
 * - зависшие предметы закрывает по дедлайну, а прогон помечает прерванным.
 * Прогон с идущим предметом (дедлайн еще не прошел) не трогается.
 */
export async function cleanupRuns(now = new Date()): Promise<CleanupResult> {
  const graceCutoff = new Date(now.getTime() - GRACE_MS);
  const idleCutoff = now.getTime() - IDLE_BETWEEN_SUBJECTS_MS;
  const result: CleanupResult = { deletedRuns: 0, deletedSessions: 0, closedRuns: 0 };

  const runs = await prisma.testRun.findMany({
    where: {
      createdAt: { lt: graceCutoff },
      OR: [
        { status: { in: ACTIVE_STATUSES } },
        { sessions: { none: {} } },
        {
          sessions: {
            some: { participants: { none: { answers: { some: { errorMessage: null } } } } },
          },
        },
      ],
    },
    select: {
      id: true,
      status: true,
      sessions: {
        select: {
          id: true,
          status: true,
          deadlineAt: true,
          finishedAt: true,
          participants: {
            select: {
              _count: { select: { answers: { where: { errorMessage: null } } } },
            },
          },
        },
      },
    },
  });

  for (const run of runs) {
    const active = run.sessions.some(
      (s) => s.status === 'RUNNING' && s.deadlineAt > graceCutoff
    );
    if (active) continue;

    const realCount = (s: (typeof run.sessions)[number]) =>
      s.participants.reduce((sum, p) => sum + p._count.answers, 0);
    const empty = run.sessions.filter((s) => realCount(s) === 0);
    const kept = run.sessions.filter((s) => realCount(s) > 0);

    if (kept.length === 0) {
      await prisma.testRun.deleteMany({ where: { id: run.id } });
      result.deletedRuns += 1;
      continue;
    }

    if (empty.length > 0) {
      await prisma.testSession.deleteMany({ where: { id: { in: empty.map((s) => s.id) } } });
      result.deletedSessions += empty.length;
    }

    const stuck = kept.filter((s) => s.status === 'RUNNING');
    for (const s of stuck) {
      await prisma.$transaction([
        prisma.aiParticipant.updateMany({
          where: { sessionId: s.id, status: 'RUNNING' },
          data: { status: 'TIMEOUT', finishedAt: s.deadlineAt },
        }),
        prisma.testSession.update({
          where: { id: s.id },
          data: { status: 'TIMEOUT', finishedAt: s.deadlineAt },
        }),
      ]);
    }

    if (!ACTIVE_STATUSES.includes(run.status)) continue;

    const lastActivity = Math.max(
      ...kept.map((s) => (s.finishedAt ?? s.deadlineAt).getTime())
    );
    const status: RunStatus | null =
      empty.length > 0
        ? 'FAILED'
        : stuck.length > 0 || lastActivity < idleCutoff
          ? 'TIMEOUT'
          : null;

    if (status) {
      await prisma.testRun.update({
        where: { id: run.id },
        data: { status, finishedAt: new Date(lastActivity) },
      });
      result.closedRuns += 1;
    }
  }

  return result;
}

/** Уборка, которая не должна ломать основной запрос */
export async function cleanupRunsSafely(): Promise<void> {
  try {
    await cleanupRuns();
  } catch (error) {
    console.error('Run cleanup failed:', error);
  }
}
