import { NextResponse } from 'next/server';
import type { RunStatus } from '@prisma/client';
import { getNextSubject, getSubjectByType } from '@/lib/test-config';
import {
  findSession,
  finishSession,
  loadQuestionRefs,
  serializeSession,
} from '@/lib/test-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FINISH_STATUSES: RunStatus[] = ['COMPLETED', 'TIMEOUT', 'FAILED'];

function parseId(value: string): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** GET /api/test/sessions/[id] — текущее состояние сессии (для восстановления после перезагрузки) */
export async function GET(
  _request: Request,
  ctx: RouteContext<'/api/test/sessions/[id]'>
) {
  const { id } = await ctx.params;
  const sessionId = parseId(id);

  if (sessionId === null) {
    return NextResponse.json({ error: 'Invalid session id' }, { status: 400 });
  }

  try {
    const session = await findSession(sessionId);
    if (!session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    const questions = await loadQuestionRefs(session.questionType);
    const next = getNextSubject(session.questionType);

    return NextResponse.json({
      session: serializeSession(session),
      questions,
      nextSubject: next
        ? { questionType: next.questionType, title: next.title }
        : null,
    });
  } catch (error) {
    console.error('Error loading test session:', error);
    return NextResponse.json(
      {
        error: 'Failed to load test session',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/test/sessions/[id] — завершение сессии.
 * body: { status: 'COMPLETED' | 'TIMEOUT' | 'FAILED' }
 */
export async function PATCH(
  request: Request,
  ctx: RouteContext<'/api/test/sessions/[id]'>
) {
  const { id } = await ctx.params;
  const sessionId = parseId(id);

  if (sessionId === null) {
    return NextResponse.json({ error: 'Invalid session id' }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const status: RunStatus = FINISH_STATUSES.includes(body.status)
      ? body.status
      : 'COMPLETED';

    const result = await finishSession(
      sessionId,
      status as 'COMPLETED' | 'TIMEOUT' | 'FAILED'
    );

    if (!result) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    // Ни один ИИ не ответил без ошибки — предмет (и пустой прогон) не сохранены
    if (result.deleted) {
      const subject = getSubjectByType(result.questionType);
      const next = getNextSubject(result.questionType);
      return NextResponse.json({
        session: null,
        deleted: true,
        runDeleted: result.runDeleted,
        runId: result.runDeleted ? null : result.runId,
        subject: { questionType: result.questionType, title: subject?.title ?? result.questionType },
        nextSubject: next
          ? { questionType: next.questionType, title: next.title }
          : null,
      });
    }

    const next = getNextSubject(result.session.questionType);

    return NextResponse.json({
      session: serializeSession(result.session),
      deleted: false,
      nextSubject: next
        ? { questionType: next.questionType, title: next.title }
        : null,
    });
  } catch (error) {
    console.error('Error finishing test session:', error);
    return NextResponse.json(
      {
        error: 'Failed to finish test session',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
