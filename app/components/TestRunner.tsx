"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { PROVIDER_BRANDS, SEAT_ORDER, seatFor } from "./classroom/brand";
import type { AgentMood, AgentVisual, AnswerFlash, BoardInfo } from "./classroom/types";
import { buildLeaderboard } from "./classroom/leaderboard";
import type { RunStandings } from "@/lib/runs";
import { agentShot, overviewShot, type CameraShot } from "./classroom/camera";
import TouchJoystick from "./classroom/TouchJoystick";
import AgentInspector from "./exam/AgentInspector";
import { BrandMark, CameraControls, GLASS, Scoreboard, SubjectStepper } from "./exam/ExamHud";
import type {
  AnswerDto,
  ParticipantDto,
  QuestionRefDto,
  RunStatus,
  SessionDto,
  SessionPayload,
  SubjectRefDto,
} from "./exam/dto";

// 3D-класс рендерится только в браузере (WebGL), без SSR
const ClassroomScene = dynamic(() => import("./classroom/ClassroomScene"), {
  ssr: false,
  loading: () => <div className="fixed inset-0 bg-[#0b0806]" />,
});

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
  // Имена и модели участников до старта теста (из настроек, без ключей)
  const [lineup, setLineup] = useState<Record<string, { name: string; model: string }>>({});

  useEffect(() => {
    let alive = true;
    const load = () => {
      fetch("/api/test/lineup")
        .then((response) => (response.ok ? response.json() : null))
        .then((data: { provider: string; name: string; model: string }[] | null) => {
          if (!alive || !Array.isArray(data)) return;
          setLineup(Object.fromEntries(data.map((seat) => [seat.provider, { name: seat.name, model: seat.model }])));
        })
        .catch(() => {});
    };
    load();
    window.addEventListener("jrt-settings-saved", load);
    return () => {
      alive = false;
      window.removeEventListener("jrt-settings-saved", load);
    };
  }, []);

  // Баллы закрытых предметов этого прогона для таблицы лидеров над доской.
  // Перечитываем при смене предмета и после его закрытия; текущий предмет
  // считается на месте из живого состояния.
  const [standings, setStandings] = useState<RunStandings | null>(null);
  const standingsRunId = session?.testRunId ?? null;
  const standingsSessionId = session?.id ?? null;
  const standingsStatus = session?.status ?? null;
  useEffect(() => {
    if (!standingsRunId) return;
    let alive = true;
    fetch(`/api/runs/${standingsRunId}/standings`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: RunStandings | null) => {
        if (alive && data) setStandings(data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [standingsRunId, standingsSessionId, standingsStatus]);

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

        // Ни один ИИ не ответил без ошибки: предмет не сохранен, прогон тоже, если он пустой
        if (data.deleted) {
          const subject = data.subject as SubjectRefDto;
          const runId = (data.runId as number | null) ?? null;
          setSession((prev) => (prev ? { ...prev, status: "FAILED" } : prev));
          setError(
            `«${subject.title}» боюнча бир дагы жасалма интеллект катасыз жооп бере алган жок, ошондуктан бул предмет сакталган жок.` +
              (data.runDeleted ? " Прогон тарыхка жазылган жок." : "")
          );
          // Повтор того же предмета (в том же прогоне, если он остался)
          setPending({
            questionType: subject.questionType,
            title: subject.title,
            runId,
          });
          return;
        }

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
        name: participant?.displayName ?? lineup[provider]?.name ?? PROVIDER_BRANDS[provider].name,
        model: participant?.model ?? lineup[provider]?.model ?? "",
        mood,
        currentQuestion: participant ? (currentQuestion[participant.id] ?? null) : null,
        answered: participant?.answeredCount ?? 0,
        total: session?.totalQuestions ?? 0,
        score: participant?.score ?? 0,
        lastFlash: flash?.kind ?? null,
        lastFlashAt: flash?.at ?? 0,
      };
    });
  }, [currentQuestion, flashes, isRunning, lineup, session]);

  const leaderboard = useMemo(
    () => buildLeaderboard(standings, session, Object.fromEntries(agents.map((agent) => [agent.provider, agent.name]))),
    [agents, session, standings]
  );

  /** Выбор агента: камера подлетает к его парте */
  const selectAgent = useCallback((provider: string | null) => {
    setSelected(provider);
    if (!provider) return;
    const seat = seatFor(provider);
    setShot((prev) => ({ value: agentShot(seat), key: prev.key + 1 }));
  }, []);

  const buttonLabel = pending
    ? pending.title
      ? `${pending.title} баштоо`
      : "Тестирлөөнү баштоо"
    : "Экзамен бүттү";

  const overview = useCallback(() => {
    setSelected(null);
    setShot((prev) => ({
      value: overviewShot(window.innerWidth / Math.max(1, window.innerHeight)),
      key: prev.key + 1,
    }));
  }, []);

  const selectedParticipant = session?.participants.find((p) => p.provider === selected) ?? null;
  const totalQuestions = session ? session.totalQuestions || questions.length : 0;
  const timeShare = session && isRunning ? Math.max(0, Math.min(1, remaining / Math.max(1, session.durationSec))) : 0;

  return (
    <>
      <div className="fixed inset-0 z-0">
        <ClassroomScene
          board={board}
          leaderboard={leaderboard}
          agents={agents}
          selected={selected}
          onSelect={selectAgent}
          shot={shot.value}
          shotKey={shot.key}
        />
      </div>

      {/* Ходьба по классу на сенсорном экране */}
      <TouchJoystick className="fixed bottom-60 left-4 z-30 md:bottom-36" />

      {/* Верх: логотип и пульт экзамена */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between gap-3 p-3 max-md:pt-16 sm:p-4 max-md:sm:pt-16">
        <BrandMark names={agents.map((agent) => agent.name)} />

        <div className="pointer-events-auto mx-auto flex flex-col items-center gap-2 md:absolute md:left-1/2 md:-translate-x-1/2">
          <div className={`flex flex-col items-center gap-2 rounded-2xl px-4 py-2.5 ${GLASS}`}>
            <SubjectStepper
              currentType={session?.questionType ?? null}
              currentDone={!!session && session.status !== "RUNNING"}
            />

            {isRunning && session ? (
              <div className="flex w-full min-w-[220px] flex-col items-center">
                <div className="max-w-[60vw] truncate text-[11px] font-medium uppercase tracking-wider text-white/55">
                  {session.subjectTitle}
                </div>
                <div
                  className={`font-mono text-3xl font-semibold tabular-nums ${
                    remaining <= 60 ? "text-rose-400" : "text-white"
                  }`}
                >
                  {formatTime(remaining)}
                </div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full transition-all duration-1000 ${
                      remaining <= 60 ? "bg-rose-400" : "bg-amber-400"
                    }`}
                    style={{ width: `${timeShare * 100}%` }}
                  />
                </div>
              </div>
            ) : restoring ? (
              <div className="py-1 text-sm text-white/70">Жүктөлүп жатат...</div>
            ) : (
              <button
                onClick={() => void startSubject()}
                disabled={starting || pending === null}
                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-6 py-2.5 text-sm font-semibold text-black shadow-lg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {starting ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-b-2 border-black" />
                    <span>Даярдалып жатат...</span>
                  </>
                ) : (
                  <span>{buttonLabel}</span>
                )}
              </button>
            )}
          </div>

          {error && (
            <div className="max-w-xl rounded-xl border border-rose-400/30 bg-rose-950/80 px-4 py-2 text-center text-xs font-medium text-rose-100 shadow-lg backdrop-blur">
              {error}
            </div>
          )}
        </div>

        {/* Место под кнопки настроек справа (они в page.tsx) */}
        <div className="hidden w-64 shrink-0 md:block" />
      </div>

      {/* Низ: табло участников и управление камерой */}
      <div
        className={`pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col gap-2 p-3 sm:p-4 ${
          selected ? "max-md:hidden md:pr-[460px]" : ""
        }`}
      >
        <CameraControls onOverview={overview} />
        {session && (
          <Scoreboard
            participants={session.participants}
            totalQuestions={totalQuestions}
            currentQuestion={currentQuestion}
            selected={selected}
            onSelect={selectAgent}
          />
        )}
      </div>

      {selected && (
        <AgentInspector
          key={selected}
          provider={selected}
          participant={selectedParticipant}
          questions={questions}
          currentNumber={
            selectedParticipant && isRunning ? (currentQuestion[selectedParticipant.id] ?? null) : null
          }
          fallbackName={lineup[selected]?.name}
          fallbackModel={lineup[selected]?.model}
          onClose={overview}
        />
      )}
    </>
  );
}
