"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { PROVIDER_BRANDS, SEAT_ORDER, seatFor } from "./classroom/brand";
import type { AgentMood, AgentVisual, AnswerFlash, BoardInfo } from "./classroom/types";
import type { CameraShot } from "./classroom/CameraRig";

// 3D-класс рендерится только в браузере (WebGL), без SSR
const ClassroomScene = dynamic(() => import("./classroom/ClassroomScene"), {
  ssr: false,
  loading: () => <div className="fixed inset-0 bg-[#0b0806]" />,
});

// ============================================================
// Типы (зеркало DTO из lib/test-service.ts)
// ============================================================

type RunStatus = "PENDING" | "RUNNING" | "COMPLETED" | "TIMEOUT" | "FAILED";

interface AnswerDto {
  questionId: number;
  questionNumber: number;
  selectedLabel: string | null;
  correctLabel: string | null;
  isCorrect: boolean;
  pointsEarned: number;
  latencyMs: number | null;
  errorMessage: string | null;
}

interface ParticipantDto {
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

interface SessionDto {
  id: number;
  testRunId: number;
  questionType: string;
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

interface QuestionRefDto {
  id: number;
  number: number;
  points: number;
  optionCount: number;
}

interface SubjectRefDto {
  questionType: string;
  title: string;
}

interface SessionPayload {
  session: SessionDto;
  questions: QuestionRefDto[];
  nextSubject: SubjectRefDto | null;
}

/** Какой предмет запустит кнопка. null — экзамен полностью пройден. */
interface PendingSubject {
  questionType: string | null; // null — первый предмет экзамена
  title: string | null;
  runId: number | null; // null — начать новый прогон
}

const STORAGE_KEY = "jrt-ai:active-test";
const MAX_CONSECUTIVE_ERRORS = 3;
const INITIAL_PENDING: PendingSubject = {
  questionType: null,
  title: null,
  runId: null,
};

const PROVIDER_ACCENT: Record<string, { dot: string; ring: string }> = {
  OPENAI: { dot: "bg-amber-500", ring: "ring-amber-400/60" },
  ANTHROPIC: { dot: "bg-purple-500", ring: "ring-purple-400/60" },
  GOOGLE: { dot: "bg-blue-500", ring: "ring-blue-400/60" },
  DEEPSEEK: { dot: "bg-orange-500", ring: "ring-orange-400/60" },
};

const STATUS_TEXT: Record<RunStatus, string> = {
  PENDING: "Күтүүдө",
  RUNNING: "Иштеп жатат",
  COMPLETED: "Бүттү",
  TIMEOUT: "Убакыт бүттү",
  FAILED: "Ката",
};

function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function secondsUntil(deadline: string): number {
  return Math.max(0, Math.round((new Date(deadline).getTime() - Date.now()) / 1000));
}

export default function TestRunner() {
  const [session, setSession] = useState<SessionDto | null>(null);
  const [questions, setQuestions] = useState<QuestionRefDto[]>([]);
  const [pending, setPending] = useState<PendingSubject | null>(INITIAL_PENDING);
  const [currentQuestion, setCurrentQuestion] = useState<Record<number, number | null>>({});
  const [remaining, setRemaining] = useState(0);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [flashes, setFlashes] = useState<Record<number, { kind: AnswerFlash; at: number }>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [shot, setShot] = useState<{ value: CameraShot | null; key: number }>({ value: null, key: 0 });

  // Флаг отмены прогона: истек таймер либо сервер закрыл сессию
  const controlRef = useRef<{ cancelled: boolean }>({ cancelled: false });
  const isRunning = session?.status === "RUNNING";

  // ----------------------------------------------------------
  // Локальные обновления состояния участников
  // ----------------------------------------------------------

  const applyAnswer = useCallback(
    (
      participantId: number,
      answer: AnswerDto,
      totals?: { answeredCount: number; correctCount: number; score: number } | null
    ) => {
      setSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          participants: prev.participants.map((participant) => {
            if (participant.id !== participantId) return participant;
            const answers = participant.answers.some(
              (a) => a.questionId === answer.questionId
            )
              ? participant.answers
              : [...participant.answers, answer];
            return {
              ...participant,
              answers,
              answeredCount: totals?.answeredCount ?? answers.length,
              correctCount:
                totals?.correctCount ?? answers.filter((a) => a.isCorrect).length,
              score:
                totals?.score ?? answers.reduce((sum, a) => sum + a.pointsEarned, 0),
            };
          }),
        };
      });
    },
    []
  );

  const setParticipantStatus = useCallback(
    (participantId: number, status: RunStatus, errorMessage?: string | null) => {
      setSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          participants: prev.participants.map((participant) =>
            participant.id === participantId
              ? {
                  ...participant,
                  status,
                  errorMessage: errorMessage ?? participant.errorMessage,
                }
              : participant
          ),
        };
      });
    },
    []
  );

  // ----------------------------------------------------------
  // Закрытие сессии на сервере
  // ----------------------------------------------------------

  const closeSession = useCallback(
    async (
      sessionId: number,
      status: "COMPLETED" | "TIMEOUT" | "FAILED",
      options: { advance: boolean; retrySubject?: SubjectRefDto } = { advance: true }
    ) => {
      window.localStorage.removeItem(STORAGE_KEY);
      setCurrentQuestion({});

      try {
        const response = await fetch(`/api/test/sessions/${sessionId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
        const data = await response.json();

        if (!response.ok) return;

        const closed = data.session as SessionDto;
        const next = data.nextSubject as SubjectRefDto | null;
        setSession(closed);

        if (!options.advance) {
          // Повтор того же предмета — но уже в новом прогоне
          setPending({
            questionType: options.retrySubject?.questionType ?? closed.questionType,
            title: options.retrySubject?.title ?? closed.subjectTitle,
            runId: null,
          });
          return;
        }

        setPending(
          next
            ? {
                questionType: next.questionType,
                title: next.title,
                runId: closed.testRunId,
              }
            : null
        );
      } catch (err) {
        console.error("Failed to finish session:", err);
      }
    },
    []
  );

  // ----------------------------------------------------------
  // Один ИИ решает все вопросы по очереди
  // ----------------------------------------------------------

  const runParticipant = useCallback(
    async (
      participant: ParticipantDto,
      questionList: QuestionRefDto[],
      control: { cancelled: boolean }
    ) => {
      const answered = new Set(participant.answers.map((a) => a.questionId));
      let consecutiveErrors = 0;
      let failure: string | null = null;

      for (const question of questionList) {
        if (control.cancelled) break;
        if (answered.has(question.id)) continue;

        setCurrentQuestion((prev) => ({ ...prev, [participant.id]: question.number }));

        try {
          const response = await fetch("/api/test/answers", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              participantId: participant.id,
              questionId: question.id,
            }),
          });

          // 409 — сессия уже закрыта (истек таймер): прекращаем прогон
          if (response.status === 409) {
            control.cancelled = true;
            break;
          }

          const data = await response.json();
          if (!response.ok) {
            throw new Error(data.details || data.error || "Request failed");
          }

          applyAnswer(participant.id, data.answer, data.totals);
          answered.add(question.id);
          const answerDto = data.answer as AnswerDto;
          setFlashes((prev) => ({
            ...prev,
            [participant.id]: {
              kind: answerDto.errorMessage ? "error" : answerDto.isCorrect ? "correct" : "wrong",
              at: Date.now(),
            },
          }));

          if (data.answer.errorMessage) {
            consecutiveErrors += 1;
            failure = data.answer.errorMessage;
          } else {
            consecutiveErrors = 0;
            failure = null;
          }
        } catch (err) {
          consecutiveErrors += 1;
          failure = err instanceof Error ? err.message : "Unknown error";
        }

        if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) break;
      }

      setCurrentQuestion((prev) => ({ ...prev, [participant.id]: null }));

      if (control.cancelled) return;

      const finalStatus: RunStatus =
        consecutiveErrors >= MAX_CONSECUTIVE_ERRORS ? "FAILED" : "COMPLETED";

      setParticipantStatus(participant.id, finalStatus, failure);

      try {
        await fetch(`/api/test/participants/${participant.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: finalStatus,
            ...(failure ? { errorMessage: failure } : {}),
          }),
        });
      } catch (err) {
        console.error("Failed to update participant:", err);
      }
    },
    [applyAnswer, setParticipantStatus]
  );

  // ----------------------------------------------------------
  // Прогон всех участников по текущему предмету
  // ----------------------------------------------------------

  const orchestrate = useCallback(
    async (payload: SessionPayload) => {
      const control = { cancelled: false };
      controlRef.current = control;

      const active = payload.session.participants.filter(
        (participant) => participant.status === "RUNNING"
      );

      // Ни у одной нейросети нет ключа — тест провести невозможно
      if (active.length === 0) {
        setError(
          "Бир дагы жасалма интеллекттин API ачкычы жок. Тууралоолордон (⚙️) ачкычтарды киргизиңиз."
        );
        await closeSession(payload.session.id, "FAILED", {
          advance: false,
          retrySubject: {
            questionType: payload.session.questionType,
            title: payload.session.subjectTitle,
          },
        });
        return;
      }

      await Promise.all(
        active.map((participant) =>
          runParticipant(participant, payload.questions, control)
        )
      );

      // Все закончили раньше срока — таймер не ждем
      if (!control.cancelled) {
        await closeSession(payload.session.id, "COMPLETED");
      }
    },
    [closeSession, runParticipant]
  );

  const applyPayload = useCallback((payload: SessionPayload) => {
    setSession(payload.session);
    setQuestions(payload.questions);
    setRemaining(secondsUntil(payload.session.deadlineAt));

    if (payload.session.status === "RUNNING") {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ sessionId: payload.session.id })
      );
    }
  }, []);

  const startSubject = useCallback(async () => {
    if (!pending) return;

    setStarting(true);
    setError(null);
    setCurrentQuestion({});

    try {
      const response = await fetch("/api/test/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionType: pending.questionType ?? undefined,
          testRunId: pending.runId ?? undefined,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.details || data.error || "Failed to start test");
      }

      const payload = data as SessionPayload;
      applyPayload(payload);
      setStarting(false);

      if (payload.questions.length === 0) {
        setError(`"${payload.session.subjectTitle}" боюнча суроолор базада жок`);
        await closeSession(payload.session.id, "FAILED", { advance: true });
        return;
      }

      await orchestrate(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Тестти баштоодо ката кетти");
    } finally {
      setStarting(false);
    }
  }, [applyPayload, closeSession, orchestrate, pending]);

  // ----------------------------------------------------------
  // Таймер
  // ----------------------------------------------------------

  useEffect(() => {
    if (!session || session.status !== "RUNNING") return;

    const tick = () => {
      const left = secondsUntil(session.deadlineAt);
      setRemaining(left);
      if (left <= 0) {
        controlRef.current.cancelled = true;
        void closeSession(session.id, "TIMEOUT");
      }
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [session, closeSession]);

  // ----------------------------------------------------------
  // Восстановление незавершенной сессии после перезагрузки страницы
  // ----------------------------------------------------------

  useEffect(() => {
    let mounted = true;

    const restore = async () => {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        setRestoring(false);
        return;
      }

      try {
        const { sessionId } = JSON.parse(stored) as { sessionId?: number };
        if (!sessionId) {
          window.localStorage.removeItem(STORAGE_KEY);
          setRestoring(false);
          return;
        }

        const response = await fetch(`/api/test/sessions/${sessionId}`);
        if (!response.ok) {
          window.localStorage.removeItem(STORAGE_KEY);
          setRestoring(false);
          return;
        }

        const payload = (await response.json()) as SessionPayload;
        if (!mounted) return;

        applyPayload(payload);
        setRestoring(false);

        if (payload.session.status !== "RUNNING") {
          window.localStorage.removeItem(STORAGE_KEY);
          setPending(
            payload.nextSubject
              ? {
                  questionType: payload.nextSubject.questionType,
                  title: payload.nextSubject.title,
                  runId: payload.session.testRunId,
                }
              : null
          );
          return;
        }

        if (secondsUntil(payload.session.deadlineAt) <= 0) {
          await closeSession(payload.session.id, "TIMEOUT");
          return;
        }

        await orchestrate(payload);
      } catch (err) {
        console.error("Failed to restore session:", err);
        window.localStorage.removeItem(STORAGE_KEY);
        if (mounted) setRestoring(false);
      }
    };

    void restore();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ----------------------------------------------------------
  // Рендер
  // ----------------------------------------------------------

  const board = useMemo<BoardInfo>(() => {
    if (session && isRunning) {
      return {
        title: session.subjectTitle,
        subtitle: `${session.totalQuestions} суроо · калган убакыт`,
        timer: formatTime(remaining),
        urgent: remaining <= 60,
      };
    }
    if (session) {
      return {
        title: session.subjectTitle,
        subtitle: pending ? `Кийинки: ${pending.title ?? ""}` : "Экзамен бүттү",
        timer: "✓",
        urgent: false,
      };
    }
    return {
      title: "Нейросеттер ЖРТ тапшырат",
      subtitle: "Тестирлөөнү баштоо үчүн жогорудагы баскычты басыңыз",
      timer: "00:00",
      urgent: false,
    };
  }, [isRunning, pending, remaining, session]);

  const agents = useMemo<AgentVisual[]>(() => {
    const finished = session && session.status !== "RUNNING";
    const bestScore = finished
      ? Math.max(0, ...session.participants.filter((p) => p.status !== "FAILED").map((p) => p.score))
      : 0;

    return SEAT_ORDER.map((provider) => {
      const participant = session?.participants.find((p) => p.provider === provider);
      let mood: AgentMood = "idle";
      if (participant) {
        if (participant.status === "RUNNING") mood = isRunning ? "thinking" : "idle";
        else if (participant.status === "FAILED") mood = "failed";
        else if (finished && bestScore > 0 && participant.score === bestScore) mood = "winner";
        else if (participant.status === "TIMEOUT") mood = "timeout";
        else mood = "done";
      }
      const flash = participant ? flashes[participant.id] : undefined;
      return {
        provider,
        name: participant?.displayName ?? PROVIDER_BRANDS[provider].name,
        model: participant?.model ?? "",
        mood,
        currentQuestion: participant ? (currentQuestion[participant.id] ?? null) : null,
        answered: participant?.answeredCount ?? 0,
        total: session?.totalQuestions ?? 0,
        score: participant?.score ?? 0,
        lastFlash: flash?.kind ?? null,
        lastFlashAt: flash?.at ?? 0,
      };
    });
  }, [currentQuestion, flashes, isRunning, session]);

  /** Выбор агента: камера подлетает к его парте */
  const selectAgent = useCallback((provider: string | null) => {
    setSelected(provider);
    if (!provider) return;
    const seat = seatFor(provider);
    const [x, , z] = seat.position;
    setShot((prev) => ({
      value: {
        position: [x * 1.08, 1.85, z + 1.75],
        target: [x, 1.15, z - 0.45],
      },
      key: prev.key + 1,
    }));
  }, []);

  const buttonLabel = pending
    ? pending.title
      ? `${pending.title} баштоо`
      : "Тестирлөөнү баштоо"
    : "Экзамен бүттү";

  return (
    <>
    <div className="fixed inset-0 z-0">
      <ClassroomScene
        board={board}
        agents={agents}
        selected={selected}
        onSelect={selectAgent}
        shot={shot.value}
        shotKey={shot.key}
      />
    </div>
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-30 w-[min(96vw,72rem)] flex flex-col items-center gap-3 pointer-events-none">
      {/* Кнопка старта / таймер */}
      <div className="pointer-events-auto">
        {isRunning ? (
          <div className="flex flex-col items-center gap-0.5 px-8 py-3 bg-white/85 backdrop-blur-md rounded-xl shadow-2xl border border-white/50">
            <div className="text-xs font-semibold uppercase tracking-wide text-gray-600">
              {session?.subjectTitle}
            </div>
            <div
              className={`text-3xl font-bold tabular-nums ${
                remaining <= 60 ? "text-red-600" : "text-gray-900"
              }`}
            >
              {formatTime(remaining)}
            </div>
            <div className="text-[11px] text-gray-500">
              Калган убакыт · {session?.totalQuestions} суроо
            </div>
          </div>
        ) : restoring ? (
          <div className="px-8 py-3 bg-white/85 backdrop-blur-md rounded-xl shadow-2xl border border-white/50 text-sm font-semibold text-gray-700">
            Жүктөлүп жатат...
          </div>
        ) : (
          <button
            onClick={() => void startSubject()}
            disabled={starting || pending === null}
            className="flex items-center gap-2 px-8 py-3 bg-gradient-to-r from-amber-600 to-orange-700 hover:from-amber-700 hover:to-orange-800 text-white font-bold rounded-xl shadow-2xl transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {starting ? (
              <>
                <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
                <span>Даярдалып жатат...</span>
              </>
            ) : (
              <span>{buttonLabel}</span>
            )}
          </button>
        )}
      </div>

      {error && (
        <div className="pointer-events-auto px-4 py-2 bg-red-50/95 border border-red-300 text-red-700 text-xs font-semibold rounded-lg shadow-lg max-w-xl text-center">
          {error}
        </div>
      )}

      {/* 4 окна: прогресс каждой нейросети */}
      {session && (
        <div className="pointer-events-auto w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {session.participants.map((participant) => (
            <ParticipantPanel
              key={participant.id}
              participant={participant}
              totalQuestions={session.totalQuestions || questions.length}
              currentNumber={currentQuestion[participant.id] ?? null}
            />
          ))}
        </div>
      )}
    </div>
    </>
  );
}

// ============================================================
// Панель одной нейросети
// ============================================================

function ParticipantPanel({
  participant,
  totalQuestions,
  currentNumber,
}: {
  participant: ParticipantDto;
  totalQuestions: number;
  currentNumber: number | null;
}) {
  const accent = PROVIDER_ACCENT[participant.provider] ?? {
    dot: "bg-gray-400",
    ring: "ring-gray-300",
  };

  const progress =
    totalQuestions > 0
      ? Math.round((participant.answeredCount / totalQuestions) * 100)
      : 0;

  const answers = [...participant.answers].sort(
    (a, b) => b.questionNumber - a.questionNumber
  );

  return (
    <div
      className={`bg-white/85 backdrop-blur-md rounded-xl shadow-xl border border-white/50 p-3 flex flex-col ${
        participant.status === "RUNNING" ? `ring-2 ${accent.ring}` : ""
      }`}
    >
      {/* Заголовок */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`w-2 h-2 rounded-full shrink-0 ${accent.dot}`} />
          <span className="text-sm font-bold text-gray-900 truncate">
            {participant.displayName}
          </span>
        </div>
        <span
          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
            participant.status === "RUNNING"
              ? "bg-blue-100 text-blue-700"
              : participant.status === "COMPLETED"
                ? "bg-green-100 text-green-700"
                : participant.status === "TIMEOUT"
                  ? "bg-amber-100 text-amber-700"
                  : "bg-red-100 text-red-700"
          }`}
        >
          {STATUS_TEXT[participant.status]}
        </span>
      </div>

      <div className="text-[10px] text-gray-500 truncate mt-0.5">
        {participant.model}
      </div>

      {/* Прогресс */}
      <div className="mt-2">
        <div className="flex items-center justify-between text-[11px] font-semibold text-gray-700">
          <span>
            {currentNumber !== null
              ? `Суроо ${currentNumber} / ${totalQuestions}`
              : `${participant.answeredCount} / ${totalQuestions} суроо`}
          </span>
          <span>
            {participant.correctCount} туура · {participant.score} балл
          </span>
        </div>
        <div className="mt-1 h-1.5 w-full bg-gray-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-amber-500 to-orange-600 transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Ошибка участника */}
      {participant.errorMessage && participant.status !== "RUNNING" && (
        <div className="mt-2 text-[10px] text-red-600 leading-snug line-clamp-3">
          {participant.errorMessage}
        </div>
      )}

      {/* Лог ответов */}
      <div className="mt-2 h-40 overflow-y-auto pr-1 space-y-1">
        {currentNumber !== null && (
          <div className="flex items-center gap-2 text-[11px] text-gray-600 bg-gray-100/80 rounded px-2 py-1">
            <span className="animate-spin rounded-full h-3 w-3 border-b-2 border-gray-500 shrink-0" />
            <span>Суроо {currentNumber} чечилип жатат...</span>
          </div>
        )}

        {answers.length === 0 && currentNumber === null && (
          <div className="text-[11px] text-gray-400 text-center py-4">Жооптор жок</div>
        )}

        {answers.map((answer) => (
          <div
            key={answer.questionId}
            className={`flex items-center gap-2 text-[11px] rounded px-2 py-1 ${
              answer.errorMessage
                ? "bg-red-50 text-red-700"
                : answer.isCorrect
                  ? "bg-green-50 text-green-800"
                  : "bg-orange-50 text-orange-800"
            }`}
          >
            <span className="font-bold shrink-0 w-8">№{answer.questionNumber}</span>
            {answer.errorMessage ? (
              <span className="truncate" title={answer.errorMessage}>
                Ката
              </span>
            ) : (
              <>
                <span className="font-semibold">({answer.selectedLabel ?? "—"})</span>
                <span className="shrink-0">{answer.isCorrect ? "✓" : "✗"}</span>
                {!answer.isCorrect && answer.correctLabel && (
                  <span className="text-gray-500">
                    туурасы: {answer.correctLabel}
                  </span>
                )}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
