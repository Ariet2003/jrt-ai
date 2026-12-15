import type { Prisma, QuestionType, RunStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import {
  SUBJECTS,
  getNextSubject,
  getSubjectByType,
  OPTION_LABELS,
} from '@/lib/test-config';
import { buildCredentials, type AiCredentials } from '@/lib/ai/providers';
import { MODEL_PRICES_SETTING, readModelPrices } from '@/lib/ai/pricing';
import { cleanupRunsSafely } from '@/lib/run-cleanup';

export const QUESTION_TYPE_VALUES: QuestionType[] = SUBJECTS.map(
  (s) => s.questionType
);

export function isQuestionType(value: unknown): value is QuestionType {
  return (
    typeof value === 'string' &&
    QUESTION_TYPE_VALUES.includes(value as QuestionType)
  );
}

/** Цены моделей: из настроек поверх цен по умолчанию */
export async function loadModelPrices() {
  const row = await prisma.setting.findUnique({
    where: { key: MODEL_PRICES_SETTING },
  });
  return readModelPrices(row?.value);
}

/** Читает настройки нейросетей из БД и превращает в список участников */
export async function loadCredentials(): Promise<AiCredentials[]> {
  const rows = await prisma.setting.findMany();
  const settings = rows.reduce<Record<string, string>>((acc, row) => {
    acc[row.key] = row.value;
    return acc;
  }, {});
  return buildCredentials(settings);
}

const sessionInclude = {
  participants: {
    orderBy: { id: 'asc' },
    include: {
      answers: { orderBy: { questionNumber: 'asc' } },
    },
  },
} satisfies Prisma.TestSessionInclude;

export type SessionWithParticipants = Prisma.TestSessionGetPayload<{
  include: typeof sessionInclude;
}>;

export async function findSession(
  sessionId: number
): Promise<SessionWithParticipants | null> {
  return prisma.testSession.findUnique({
    where: { id: sessionId },
    include: sessionInclude,
  });
}

/** Ошибка, из-за которой прогон не начинается: показывается пользователю как есть */
export class RunStartError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RunStartError';
  }
}

/**
 * Создает (или возвращает существующую) сессию по предмету.
 * Участники создаются для всех 4 провайдеров; те, у кого нет API ключа,
 * сразу помечаются как FAILED с описанием причины.
 */
export async function startSession(params: {
  questionType: QuestionType;
  testRunId?: number | null;
}): Promise<{ session: SessionWithParticipants; runId: number }> {
  const subject = getSubjectByType(params.questionType);
  if (!subject) {
    throw new Error(`Unknown question type: ${params.questionType}`);
  }

  // Заодно убираем брошенные прогоны, чтобы история оставалась чистой
  await cleanupRunsSafely();

  // Без ключей прогон не начинаем, чтобы в истории не оставались пустые прогоны
  const credentials = await loadCredentials();
  if (!credentials.some((c) => c.apiKey)) {
    throw new RunStartError(
      'Бир дагы жасалма интеллекттин API ачкычы жок. Тууралоолордон (⚙️) ачкычтарды киргизиңиз.'
    );
  }

  const questions = await prisma.question.findMany({
    where: { questionType: params.questionType },
    select: { id: true, points: true },
    orderBy: { id: 'asc' },
  });

  if (questions.length === 0) {
    throw new RunStartError(`«${subject.title}» боюнча суроолор базада жок`);
  }

  // Существующий прогон или новый
  let runId = params.testRunId ?? null;
  if (runId !== null) {
    const existingRun = await prisma.testRun.findUnique({
      where: { id: runId },
    });
    if (!existingRun) {
      runId = null;
    } else if (existingRun.status !== 'RUNNING') {
      // Продолжение прогона (например, повтор предмета после сбоя)
      await prisma.testRun.update({
        where: { id: runId },
        data: { status: 'RUNNING', finishedAt: null },
      });
    }
  }
  if (runId === null) {
    const run = await prisma.testRun.create({ data: { status: 'RUNNING' } });
    runId = run.id;
  }

  // Идемпотентность: сессия по этому предмету в рамках прогона уже могла быть создана
  const existing = await prisma.testSession.findUnique({
    where: { testRunId_questionType: { testRunId: runId, questionType: params.questionType } },
    include: sessionInclude,
  });
  if (existing) {
    return { session: existing, runId };
  }

  const startedAt = new Date();
  const durationSec = subject.durationMin * 60;

  const session = await prisma.testSession.create({
    data: {
      testRunId: runId,
      questionType: params.questionType,
      durationSec,
      totalQuestions: questions.length,
      totalPoints: questions.reduce((sum, q) => sum + q.points, 0),
      status: 'RUNNING',
      startedAt,
      deadlineAt: new Date(startedAt.getTime() + durationSec * 1000),
      participants: {
        create: credentials.map((c) => ({
          provider: c.provider,
          displayName: c.displayName,
          model: c.model,
          status: c.apiKey ? ('RUNNING' as RunStatus) : ('FAILED' as RunStatus),
          errorMessage: c.apiKey
            ? null
            : 'API ачкычы тууралоолордо көрсөтүлгөн эмес',
        })),
      },
    },
    include: sessionInclude,
  });

  return { session, runId };
}

/** Пересчитывает итоги участника по сохраненным ответам */
export async function refreshParticipantTotals(
  participantId: number
): Promise<void> {
  const answers = await prisma.aiAnswer.findMany({
    where: { participantId },
    select: {
      isCorrect: true,
      pointsEarned: true,
      inputTokens: true,
      outputTokens: true,
      costUsd: true,
    },
  });

  await prisma.aiParticipant.update({
    where: { id: participantId },
    data: {
      answeredCount: answers.length,
      correctCount: answers.filter((a) => a.isCorrect).length,
      score: answers.reduce((sum, a) => sum + a.pointsEarned, 0),
      inputTokens: answers.reduce((sum, a) => sum + (a.inputTokens ?? 0), 0),
      outputTokens: answers.reduce((sum, a) => sum + (a.outputTokens ?? 0), 0),
      costUsd: answers.reduce((sum, a) => sum + (a.costUsd ?? 0), 0),
    },
  });
}

/** Ответ без ошибки: модель реально ответила (даже если ответ не распознан) */
export const REAL_ANSWER = { errorMessage: null } satisfies Prisma.AiAnswerWhereInput;

/** Сколько реальных ответов есть в предмете */
export async function countRealAnswers(sessionId: number): Promise<number> {
  return prisma.aiAnswer.count({
    where: { ...REAL_ANSWER, participant: { sessionId } },
  });
}

export type FinishResult =
  | { deleted: false; session: SessionWithParticipants }
  | {
      deleted: true;
      /** Прогон тоже удален: в нем не осталось ни одного предмета */
      runDeleted: boolean;
      runId: number;
      questionType: QuestionType;
    };

/**
 * Удаляет предмет без реальных ответов, а вместе с ним и прогон,
 * если в прогоне больше ничего не осталось. Возвращает, удален ли прогон.
 */
export async function discardSession(
  sessionId: number,
  testRunId: number,
  finishedAt: Date
): Promise<boolean> {
  await prisma.testSession.delete({ where: { id: sessionId } });
  const remaining = await prisma.testSession.count({ where: { testRunId } });
  if (remaining === 0) {
    await prisma.testRun.deleteMany({ where: { id: testRunId } });
    return true;
  }
  // Прогон с уже сохраненными предметами остается, но помечается как прерванный
  await prisma.testRun.update({
    where: { id: testRunId },
    data: { status: 'FAILED', finishedAt },
  });
  return false;
}

/**
 * Завершает сессию: помечает участников и саму сессию,
 * а также закрывает прогон, если это был последний предмет.
 * Предмет, в котором ни один ИИ не ответил без ошибки, не сохраняется,
 * а прогон без сохраненных предметов удаляется целиком.
 */
export async function finishSession(
  sessionId: number,
  status: Extract<RunStatus, 'COMPLETED' | 'TIMEOUT' | 'FAILED'>
): Promise<FinishResult | null> {
  const session = await findSession(sessionId);
  if (!session) return null;

  const finishedAt = new Date();

  if ((await countRealAnswers(sessionId)) === 0) {
    const runDeleted = await discardSession(sessionId, session.testRunId, finishedAt);
    return {
      deleted: true,
      runDeleted,
      runId: session.testRunId,
      questionType: session.questionType,
    };
  }

  await prisma.$transaction([
    prisma.aiParticipant.updateMany({
      where: { sessionId, status: 'RUNNING' },
      data: { status, finishedAt },
    }),
    prisma.testSession.update({
      where: { id: sessionId },
      data: { status, finishedAt },
    }),
  ]);

  // Последний предмет — закрываем весь прогон
  if (!getNextSubject(session.questionType)) {
    await prisma.testRun.update({
      where: { id: session.testRunId },
      data: { status: 'COMPLETED', finishedAt },
    });
  }

  const finished = await findSession(sessionId);
  return finished ? { deleted: false, session: finished } : null;
}

/** Метки вариантов (А, Б, В, ...) по количеству вариантов */
export function labelsFor(count: number): string[] {
  return Array.from(
    { length: count },
    (_, index) => OPTION_LABELS[index] ?? String(index + 1)
  );
}

// ============================================================
// Сериализация для клиента
// ============================================================

export interface AnswerDto {
  questionId: number;
  questionNumber: number;
  selectedLabel: string | null;
  correctLabel: string | null;
  isCorrect: boolean;
  pointsEarned: number;
  latencyMs: number | null;
  reasoning: string | null;
  errorMessage: string | null;
}

export interface ParticipantDto {
  id: number;
  provider: string;
  displayName: string;
  model: string;
  status: RunStatus;
  answeredCount: number;
  correctCount: number;
  score: number;
  errorMessage: string | null;
  answers: AnswerDto[];
}

export interface SessionDto {
  id: number;
  testRunId: number;
  questionType: QuestionType;
  subjectTitle: string;
  durationSec: number;
  totalQuestions: number;
  totalPoints: number;
  status: RunStatus;
  startedAt: string;
  deadlineAt: string;
  finishedAt: string | null;
  participants: ParticipantDto[];
}

export function serializeSession(session: SessionWithParticipants): SessionDto {
  const subject = getSubjectByType(session.questionType);

  return {
    id: session.id,
    testRunId: session.testRunId,
    questionType: session.questionType,
    subjectTitle: subject?.title ?? session.questionType,
    durationSec: session.durationSec,
    totalQuestions: session.totalQuestions,
    totalPoints: session.totalPoints,
    status: session.status,
    startedAt: session.startedAt.toISOString(),
    deadlineAt: session.deadlineAt.toISOString(),
    finishedAt: session.finishedAt?.toISOString() ?? null,
    participants: session.participants.map((participant) => ({
      id: participant.id,
      provider: participant.provider,
      displayName: participant.displayName,
      model: participant.model,
      status: participant.status,
      answeredCount: participant.answeredCount,
      correctCount: participant.correctCount,
      score: participant.score,
      errorMessage: participant.errorMessage,
      answers: participant.answers.map((answer) => ({
        questionId: answer.questionId,
        questionNumber: answer.questionNumber,
        selectedLabel: answer.selectedLabel,
        correctLabel: answer.correctLabel,
        isCorrect: answer.isCorrect,
        pointsEarned: answer.pointsEarned,
        latencyMs: answer.latencyMs,
        reasoning: answer.reasoning,
        errorMessage: answer.errorMessage,
      })),
    })),
  };
}

export interface QuestionRefDto {
  id: number;
  number: number;
  points: number;
  optionCount: number;
}

/** Список вопросов предмета без правильных ответов — только для отображения прогресса */
export async function loadQuestionRefs(
  questionType: QuestionType
): Promise<QuestionRefDto[]> {
  const questions = await prisma.question.findMany({
    where: { questionType },
    select: { id: true, points: true, _count: { select: { options: true } } },
    orderBy: { id: 'asc' },
  });

  return questions.map((question, index) => ({
    id: question.id,
    number: index + 1,
    points: question.points,
    optionCount: question._count.options,
  }));
}
