import { NextResponse } from 'next/server';
import { SUBJECTS, getNextSubject } from '@/lib/test-config';
import {
  RunStartError,
  isQuestionType,
  loadQuestionRefs,
  serializeSession,
  startSession,
} from '@/lib/test-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/test/sessions
 * Создает сессию тестирования по предмету и участников (4 ИИ).
 * body: { questionType?: QuestionType, testRunId?: number }
 * Если questionType не указан — берется первый предмет экзамена.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const questionType = isQuestionType(body.questionType)
      ? body.questionType
      : SUBJECTS[0].questionType;

    const testRunId =
      typeof body.testRunId === 'number' && Number.isInteger(body.testRunId)
        ? body.testRunId
        : null;

    const { session } = await startSession({ questionType, testRunId });
    const questions = await loadQuestionRefs(questionType);
    const next = getNextSubject(questionType);

    return NextResponse.json({
      session: serializeSession(session),
      questions,
      nextSubject: next
        ? { questionType: next.questionType, title: next.title }
        : null,
    });
  } catch (error) {
    if (error instanceof RunStartError) {
      return NextResponse.json(
        { error: 'Cannot start test', details: error.message },
        { status: 400 }
      );
    }
    console.error('Error starting test session:', error);
    return NextResponse.json(
      {
        error: 'Failed to start test session',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
