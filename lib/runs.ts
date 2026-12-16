import type { QuestionType, RunStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { OPTION_LABELS, SUBJECTS, getSubjectIndex } from '@/lib/test-config';
import { loadModelPrices } from '@/lib/test-service';
import { cleanupRunsSafely } from '@/lib/run-cleanup';

// ============================================================
// История прогонов: данные для страниц /runs и /runs/[id]
// ============================================================

/** Места за партами слева направо (как SEAT_ORDER в классе) */
const SEATS = ['OPENAI', 'GOOGLE', 'ANTHROPIC', 'DEEPSEEK'] as const;

function seatIndex(provider: string): number {
  const index = (SEATS as readonly string[]).indexOf(provider);
  return index === -1 ? SEATS.length : index;
}

/** Итоги одного участника (за предмет или за весь прогон) */
export interface SeatTotals {
  provider: string;
  displayName: string;
  /** Модели участника (в разных предметах могли быть разные) */
  models: string[];
  answered: number;
  correct: number;
  score: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  /** Сколько ответов с токенами, но без цены (цена модели не задана) */
  unpricedAnswers: number;
  status: RunStatus | null;
  errorMessage: string | null;
}

export interface RunSummary {
  id: number;
  status: RunStatus;
  startedAt: string;
  finishedAt: string | null;
  /** Сколько предметов начато из пяти */
  subjectsStarted: number;
  subjectsTotal: number;
  totalPoints: number;
  totalQuestions: number;
  seats: SeatTotals[];
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  unpricedAnswers: number;
}

function emptySeat(provider: string, displayName: string): SeatTotals {
  return {
    provider,
    displayName,
    models: [],
    answered: 0,
    correct: 0,
    score: 0,
    inputTokens: 0,
    outputTokens: 0,
    costUsd: 0,
    unpricedAnswers: 0,
    status: null,
    errorMessage: null,
  };
}

function addParticipant(
  seat: SeatTotals,
  p: {
    model: string;
    answeredCount: number;
    correctCount: number;
    score: number;
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
    status: RunStatus;
    errorMessage: string | null;
  },
  unpriced: number
) {
  if (!seat.models.includes(p.model)) seat.models.push(p.model);
  seat.answered += p.answeredCount;
  seat.correct += p.correctCount;
  seat.score += p.score;
  seat.inputTokens += p.inputTokens;
  seat.outputTokens += p.outputTokens;
  seat.costUsd += p.costUsd;
  seat.unpricedAnswers += unpriced;
  seat.errorMessage = seat.errorMessage ?? p.errorMessage;
}

/** Ответы с токенами, но без стоимости — по участникам */
async function unpricedByParticipant(participantIds: number[]) {
  if (participantIds.length === 0) return new Map<number, number>();
  const rows = await prisma.aiAnswer.groupBy({
    by: ['participantId'],
    where: {
      participantId: { in: participantIds },
      costUsd: null,
      outputTokens: { not: null },
    },
    _count: { _all: true },
  });
  return new Map(rows.map((row) => [row.participantId, row._count._all]));
}

/** Список прогонов, новые сверху */
export async function listRuns(limit = 100): Promise<RunSummary[]> {
  await cleanupRunsSafely();
  const runs = await prisma.testRun.findMany({
    orderBy: { startedAt: 'desc' },
    take: limit,
    include: {
      sessions: {
        include: { participants: true },
      },
    },
  });

  const unpriced = await unpricedByParticipant(
    runs.flatMap((r) => r.sessions.flatMap((s) => s.participants.map((p) => p.id)))
  );

  return runs.map((run) => {
    const seats = new Map<string, SeatTotals>();
    for (const session of run.sessions) {
      for (const p of session.participants) {
        const seat = seats.get(p.provider) ?? emptySeat(p.provider, p.displayName);
        seats.set(p.provider, seat);
        addParticipant(seat, p, unpriced.get(p.id) ?? 0);
      }
    }
    const list = [...seats.values()].sort(
      (a, b) => seatIndex(a.provider) - seatIndex(b.provider)
    );
    return {
      id: run.id,
      status: run.status,
      startedAt: run.startedAt.toISOString(),
      finishedAt: run.finishedAt?.toISOString() ?? null,
      subjectsStarted: run.sessions.length,
      subjectsTotal: SUBJECTS.length,
      totalPoints: run.sessions.reduce((sum, s) => sum + s.totalPoints, 0),
      totalQuestions: run.sessions.reduce((sum, s) => sum + s.totalQuestions, 0),
      seats: list,
      inputTokens: list.reduce((sum, s) => sum + s.inputTokens, 0),
      outputTokens: list.reduce((sum, s) => sum + s.outputTokens, 0),
      costUsd: list.reduce((sum, s) => sum + s.costUsd, 0),
      unpricedAnswers: list.reduce((sum, s) => sum + s.unpricedAnswers, 0),
    };
  });
}

// ------------------------------------------------------------
// Один прогон целиком
// ------------------------------------------------------------

export interface RunAnswer {
  id: number;
  selectedLabel: string | null;
  isCorrect: boolean;
  pointsEarned: number;
  latencyMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
  reasoning: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface RunQuestion {
  id: number;
  number: number;
  points: number;
  questionText: string | null;
  imageUrl: string | null;
  /** id текста для чтения (сам текст в RunDetail.readingTexts) */
  readingTextId: number | null;
  correctLabel: string | null;
  options: { label: string; textValue: string | null; imageUrl: string | null; isCorrect: boolean }[];
  /** Ответы по провайдеру (месту за партой) */
  answers: Record<string, RunAnswer>;
}

export interface RunSubject {
  sessionId: number;
  questionType: QuestionType;
  title: string;
  status: RunStatus;
  startedAt: string;
  finishedAt: string | null;
  durationSec: number;
  totalQuestions: number;
  totalPoints: number;
  seats: SeatTotals[];
  questions: RunQuestion[];
}

export interface RunDetail {
  run: RunSummary;
  subjects: RunSubject[];
  readingTexts: Record<number, string>;
  /** Модели без цены (для подсказки «впишите цену») */
  unpricedModels: string[];
}

export async function getRun(id: number): Promise<RunDetail | null> {
  await cleanupRunsSafely();
  const run = await prisma.testRun.findUnique({
    where: { id },
    include: {
      sessions: {
        include: {
          participants: {
            include: {
              answers: {
                select: {
                  id: true,
                  questionId: true,
                  selectedLabel: true,
                  isCorrect: true,
                  pointsEarned: true,
                  latencyMs: true,
                  inputTokens: true,
                  outputTokens: true,
                  costUsd: true,
                  reasoning: true,
                  errorMessage: true,
                  createdAt: true,
                },
              },
            },
          },
        },
      },
    },
  });
  if (!run) return null;

  const sessions = [...run.sessions].sort(
    (a, b) => getSubjectIndex(a.questionType) - getSubjectIndex(b.questionType)
  );

  // Вопросы всех начатых предметов; номер вопроса — порядок по id, как в тесте
  const questions = await prisma.question.findMany({
    where: { questionType: { in: sessions.map((s) => s.questionType) } },
    orderBy: { id: 'asc' },
    include: { options: { orderBy: { id: 'asc' } } },
  });

  const readingIds = [
    ...new Set(questions.map((q) => q.readingTextId).filter((v): v is number => v !== null)),
  ];
  const readings = readingIds.length
    ? await prisma.readingText.findMany({ where: { id: { in: readingIds } } })
    : [];

  const prices = await loadModelPrices();
  const unpricedModels = new Set<string>();

  const subjects: RunSubject[] = sessions.map((session) => {
    const answersByQuestion = new Map<number, Record<string, RunAnswer>>();
    const seats: SeatTotals[] = [];

    for (const p of [...session.participants].sort(
      (a, b) => seatIndex(a.provider) - seatIndex(b.provider)
    )) {
      let unpriced = 0;
      for (const a of p.answers) {
        if (a.costUsd === null && a.outputTokens !== null) unpriced++;
        const map = answersByQuestion.get(a.questionId) ?? {};
        map[p.provider] = {
          id: a.id,
          selectedLabel: a.selectedLabel,
          isCorrect: a.isCorrect,
          pointsEarned: a.pointsEarned,
          latencyMs: a.latencyMs,
          inputTokens: a.inputTokens,
          outputTokens: a.outputTokens,
          costUsd: a.costUsd,
          reasoning: a.reasoning,
          errorMessage: a.errorMessage,
          createdAt: a.createdAt.toISOString(),
        };
        answersByQuestion.set(a.questionId, map);
      }
      if (unpriced > 0 && !prices[p.model]) unpricedModels.add(p.model);
      const seat = emptySeat(p.provider, p.displayName);
      addParticipant(seat, p, unpriced);
      seat.status = p.status;
      seats.push(seat);
    }

    const subjectQuestions = questions
      .filter((q) => q.questionType === session.questionType)
      .map((q, index): RunQuestion => {
        const correctIndex = q.options.findIndex((o) => o.isCorrect);
        return {
          id: q.id,
          number: index + 1,
          points: q.points,
          questionText: q.questionText,
          imageUrl: q.imageUrl,
          readingTextId: q.readingTextId,
          correctLabel: correctIndex >= 0 ? OPTION_LABELS[correctIndex] ?? null : null,
          options: q.options.map((o, i) => ({
            label: OPTION_LABELS[i] ?? String(i + 1),
            textValue: o.textValue,
            imageUrl: o.imageUrl,
            isCorrect: o.isCorrect,
          })),
          answers: answersByQuestion.get(q.id) ?? {},
        };
      });

    return {
      sessionId: session.id,
      questionType: session.questionType,
      title: SUBJECTS.find((s) => s.questionType === session.questionType)?.title ?? session.questionType,
      status: session.status,
      startedAt: session.startedAt.toISOString(),
      finishedAt: session.finishedAt?.toISOString() ?? null,
      durationSec: session.durationSec,
      totalQuestions: session.totalQuestions,
      totalPoints: session.totalPoints,
      seats,
      questions: subjectQuestions,
    };
  });

  // Итоги прогона из итогов предметов
  const seatTotals = new Map<string, SeatTotals>();
  for (const subject of subjects) {
    for (const s of subject.seats) {
      const total = seatTotals.get(s.provider) ?? emptySeat(s.provider, s.displayName);
      seatTotals.set(s.provider, total);
      for (const m of s.models) if (!total.models.includes(m)) total.models.push(m);
      total.answered += s.answered;
      total.correct += s.correct;
      total.score += s.score;
      total.inputTokens += s.inputTokens;
      total.outputTokens += s.outputTokens;
      total.costUsd += s.costUsd;
      total.unpricedAnswers += s.unpricedAnswers;
    }
  }
  const seatList = [...seatTotals.values()].sort(
    (a, b) => seatIndex(a.provider) - seatIndex(b.provider)
  );

  return {
    run: {
      id: run.id,
      status: run.status,
      startedAt: run.startedAt.toISOString(),
      finishedAt: run.finishedAt?.toISOString() ?? null,
      subjectsStarted: sessions.length,
      subjectsTotal: SUBJECTS.length,
      totalPoints: sessions.reduce((sum, s) => sum + s.totalPoints, 0),
      totalQuestions: sessions.reduce((sum, s) => sum + s.totalQuestions, 0),
      seats: seatList,
      inputTokens: seatList.reduce((sum, s) => sum + s.inputTokens, 0),
      outputTokens: seatList.reduce((sum, s) => sum + s.outputTokens, 0),
      costUsd: seatList.reduce((sum, s) => sum + s.costUsd, 0),
      unpricedAnswers: seatList.reduce((sum, s) => sum + s.unpricedAnswers, 0),
    },
    subjects,
    readingTexts: Object.fromEntries(readings.map((r) => [r.id, r.text])),
    unpricedModels: [...unpricedModels],
  };
}

// ------------------------------------------------------------
// Таблица лидеров в классе: итоги по предметам одного прогона
// ------------------------------------------------------------

export interface StandingSeat {
  provider: string;
  displayName: string;
  score: number;
  correct: number;
  answered: number;
}

export interface StandingSection {
  questionType: QuestionType;
  totalPoints: number;
  status: RunStatus;
  seats: StandingSeat[];
}

export interface RunStandings {
  runId: number;
  sections: StandingSection[];
}

/** Легкий запрос без ответов и вопросов: класс зовет его после каждого предмета */
export async function getRunStandings(runId: number): Promise<RunStandings | null> {
  const run = await prisma.testRun.findUnique({
    where: { id: runId },
    select: {
      id: true,
      sessions: {
        select: {
          questionType: true,
          totalPoints: true,
          status: true,
          participants: {
            select: {
              provider: true,
              displayName: true,
              score: true,
              correctCount: true,
              answeredCount: true,
            },
          },
        },
      },
    },
  });
  if (!run) return null;

  return {
    runId: run.id,
    sections: [...run.sessions]
      .sort((a, b) => getSubjectIndex(a.questionType) - getSubjectIndex(b.questionType))
      .map((session) => ({
        questionType: session.questionType,
        totalPoints: session.totalPoints,
        status: session.status,
        seats: [...session.participants]
          .sort((a, b) => seatIndex(a.provider) - seatIndex(b.provider))
          .map((p) => ({
            provider: p.provider,
            displayName: p.displayName,
            score: p.score,
            correct: p.correctCount,
            answered: p.answeredCount,
          })),
      })),
  };
}
