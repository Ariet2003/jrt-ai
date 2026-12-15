import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSubjectByType } from '@/lib/test-config';
import {
  loadCredentials,
  loadModelPrices,
  refreshParticipantTotals,
} from '@/lib/test-service';
import { costOf } from '@/lib/ai/pricing';
import { askAi } from '@/lib/ai/providers';
import {
  ANSWER_FORMAT,
  buildPrompt,
  labelForIndex,
  parseReply,
  toAbsoluteUrl,
} from '@/lib/ai/grading';
import { buildSystemPrompt } from '@/lib/ai/zhrt-guide';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * POST /api/test/answers
 * Отправляет один вопрос одной нейросети, проверяет ответ и сохраняет его в БД.
 * body: { participantId: number, questionId: number }
 */
export async function POST(request: Request) {
  let body: { participantId?: unknown; questionId?: unknown };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const participantId = Number(body.participantId);
  const questionId = Number(body.questionId);

  if (!Number.isInteger(participantId) || !Number.isInteger(questionId)) {
    return NextResponse.json(
      { error: 'participantId and questionId are required' },
      { status: 400 }
    );
  }

  try {
    const participant = await prisma.aiParticipant.findUnique({
      where: { id: participantId },
      include: { session: true },
    });

    if (!participant) {
      return NextResponse.json(
        { error: 'Participant not found' },
        { status: 404 }
      );
    }

    const { session } = participant;

    // Время вышло или сессия уже закрыта — новые ответы не принимаем
    if (session.status !== 'RUNNING' || session.deadlineAt.getTime() <= Date.now()) {
      return NextResponse.json(
        { expired: true, error: 'Session is not running anymore' },
        { status: 409 }
      );
    }

    // Идемпотентность: повторный запрос возвращает уже сохраненный ответ
    const existing = await prisma.aiAnswer.findUnique({
      where: { participantId_questionId: { participantId, questionId } },
    });
    if (existing) {
      return NextResponse.json({ answer: serialize(existing) });
    }

    const question = await prisma.question.findUnique({
      where: { id: questionId },
      include: {
        options: { orderBy: { id: 'asc' } },
        readingText: true,
      },
    });

    if (!question || question.questionType !== session.questionType) {
      return NextResponse.json(
        { error: 'Question does not belong to this session' },
        { status: 400 }
      );
    }

    // Порядковый номер вопроса внутри предмета
    const ids = await prisma.question.findMany({
      where: { questionType: session.questionType },
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    const questionNumber = ids.findIndex((q) => q.id === questionId) + 1;

    const correctIndex = question.options.findIndex((o) => o.isCorrect);
    const correctLabel = correctIndex >= 0 ? labelForIndex(correctIndex) : null;

    const credentials = (await loadCredentials()).find(
      (c) => c.provider === participant.provider
    );

    const origin = new URL(request.url).origin;
    const imageUrls = [
      toAbsoluteUrl(question.imageUrl, origin),
      ...question.options.map((o) => toAbsoluteUrl(o.imageUrl, origin)),
    ].filter((url): url is string => url !== null);

    const subject = getSubjectByType(session.questionType);
    const prompt = buildPrompt(subject?.title ?? session.questionType, {
      questionNumber,
      questionText: question.questionText,
      imageUrl: question.imageUrl,
      readingText: question.readingText?.text ?? null,
      options: question.options.map((o) => ({
        id: o.id,
        textValue: o.textValue,
        imageUrl: o.imageUrl,
      })),
    });

    let selectedIndex: number | null = null;
    let reasoning: string | null = null;
    let rawResponse: string | null = null;
    let latencyMs: number | null = null;
    let inputTokens: number | null = null;
    let outputTokens: number | null = null;
    let costUsd: number | null = null;
    let errorMessage: string | null = null;

    if (!credentials) {
      errorMessage = 'Провайдердин тууралоолору табылган жок';
    } else {
      try {
        const reply = await askAi(credentials, {
          system: buildSystemPrompt(
            session.questionType,
            subject?.title ?? session.questionType,
            ANSWER_FORMAT
          ),
          prompt,
          imageUrls,
        });
        rawResponse = reply.text.slice(0, 10000);
        latencyMs = reply.latencyMs;
        if (reply.usage) {
          inputTokens = reply.usage.inputTokens;
          outputTokens = reply.usage.outputTokens;
          costUsd = costOf(
            await loadModelPrices(),
            credentials.model,
            inputTokens,
            outputTokens
          );
        }
        const parsed = parseReply(reply.text, question.options.length);
        selectedIndex = parsed.selectedIndex;
        reasoning = parsed.reasoning;

        if (selectedIndex === null) {
          errorMessage = 'Жооп таанылган жок (unparseable answer)';
        }
      } catch (error) {
        errorMessage =
          error instanceof Error ? error.message.slice(0, 1000) : 'Unknown error';
      }
    }

    const selectedOption =
      selectedIndex !== null ? question.options[selectedIndex] : null;
    const isCorrect = selectedOption?.isCorrect ?? false;

    const answer = await prisma.aiAnswer.create({
      data: {
        participantId,
        questionId,
        questionNumber,
        selectedOptionId: selectedOption?.id ?? null,
        selectedLabel: selectedIndex !== null ? labelForIndex(selectedIndex) : null,
        correctLabel,
        isCorrect,
        pointsEarned: isCorrect ? question.points : 0,
        latencyMs,
        inputTokens,
        outputTokens,
        costUsd,
        rawResponse,
        reasoning,
        errorMessage,
      },
    });

    await refreshParticipantTotals(participantId);

    const totals = await prisma.aiParticipant.findUnique({
      where: { id: participantId },
      select: { answeredCount: true, correctCount: true, score: true },
    });

    return NextResponse.json({ answer: serialize(answer), totals });
  } catch (error) {
    console.error('Error processing AI answer:', error);
    return NextResponse.json(
      {
        error: 'Failed to process answer',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

type StoredAnswer = {
  questionId: number;
  questionNumber: number;
  selectedLabel: string | null;
  correctLabel: string | null;
  isCorrect: boolean;
  pointsEarned: number;
  latencyMs: number | null;
  reasoning: string | null;
  errorMessage: string | null;
};

function serialize(answer: StoredAnswer) {
  return {
    questionId: answer.questionId,
    questionNumber: answer.questionNumber,
    selectedLabel: answer.selectedLabel,
    correctLabel: answer.correctLabel,
    isCorrect: answer.isCorrect,
    pointsEarned: answer.pointsEarned,
    latencyMs: answer.latencyMs,
    reasoning: answer.reasoning,
    errorMessage: answer.errorMessage,
  };
}
