"use client";

import { useEffect, useMemo, useState } from "react";
import RichText from "./RichText";
import { brandFor } from "../classroom/brand";
import type { AnswerDto, ParticipantDto, QuestionRefDto, RunStatus } from "./dto";

export interface QuestionDetail {
  id: number;
  questionText: string | null;
  imageUrl: string | null;
  points: number;
  readingText: string | null;
  options: {
    id: number;
    label: string;
    textValue: string | null;
    imageUrl: string | null;
    isCorrect: boolean;
  }[];
}

const STATUS_TEXT: Record<RunStatus, string> = {
  PENDING: "Күтүүдө",
  RUNNING: "Иштеп жатат",
  COMPLETED: "Бүттү",
  TIMEOUT: "Убакыт бүттү",
  FAILED: "Ката",
};

const STATUS_STYLE: Record<RunStatus, string> = {
  PENDING: "bg-white/10 text-white/70",
  RUNNING: "bg-sky-400/15 text-sky-300",
  COMPLETED: "bg-emerald-400/15 text-emerald-300",
  TIMEOUT: "bg-amber-400/15 text-amber-300",
  FAILED: "bg-rose-400/15 text-rose-300",
};

// Кэш вопросов: один и тот же вопрос открывают у разных агентов
const questionCache = new Map<number, Promise<QuestionDetail>>();

function loadQuestion(id: number): Promise<QuestionDetail> {
  let pending = questionCache.get(id);
  if (!pending) {
    pending = fetch(`/api/questions/${id}`).then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.details || data.error || "Суроо жүктөлгөн жок");
      return data as QuestionDetail;
    });
    pending.catch(() => questionCache.delete(id));
    questionCache.set(id, pending);
  }
  return pending;
}

function formatSeconds(ms: number | null): string {
  if (ms === null) return "—";
  return `${(ms / 1000).toFixed(1)} сек`;
}

export default function AgentInspector({
  provider,
  participant,
  questions,
  currentNumber,
  fallbackName,
  fallbackModel,
  onClose,
}: {
  provider: string;
  /** Имя и модель места до старта теста */
  fallbackName?: string;
  fallbackModel?: string;
  participant: ParticipantDto | null;
  questions: QuestionRefDto[];
  currentNumber: number | null;
  onClose: () => void;
}) {
  const brand = brandFor(provider);
  const answers = useMemo(() => participant?.answers ?? [], [participant]);
  const byQuestion = useMemo(() => new Map(answers.map((a) => [a.questionId, a])), [answers]);

  // По умолчанию показываем последний ответ; если пользователь выбрал вопрос — держим его
  const [pinnedQuestion, setPinnedQuestion] = useState<number | null>(null);
  const latest = answers.length
    ? answers.reduce((best, a) => (a.questionNumber > best.questionNumber ? a : best))
    : null;
  const activeId = pinnedQuestion ?? latest?.questionId ?? null;
  const activeAnswer = activeId !== null ? byQuestion.get(activeId) ?? null : null;
  const activeRef = questions.find((q) => q.id === activeId) ?? null;

  const answeredWithLatency = answers.filter((a) => a.latencyMs !== null);
  const avgLatency = answeredWithLatency.length
    ? answeredWithLatency.reduce((sum, a) => sum + (a.latencyMs ?? 0), 0) / answeredWithLatency.length
    : null;

  return (
    <aside
      className="pointer-events-auto fixed z-40 flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#14100d]/85 text-white shadow-2xl backdrop-blur-xl
        inset-x-2 bottom-2 h-[64vh]
        md:inset-x-auto md:right-4 md:top-20 md:bottom-4 md:h-auto md:w-[430px]"
      aria-label={`${participant?.displayName ?? fallbackName ?? brand.name} — агенттин панели`}
    >
      {/* Шапка */}
      <div className="flex items-start gap-3 border-b border-white/10 px-4 py-3">
        <span className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ background: brand.accent, boxShadow: `0 0 12px ${brand.accent}` }} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-base font-semibold">{participant?.displayName ?? fallbackName ?? brand.name}</h2>
            {participant && (
              <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${STATUS_STYLE[participant.status]}`}>
                {STATUS_TEXT[participant.status]}
              </span>
            )}
          </div>
          <div className="truncate font-mono text-[11px] text-white/50">{participant?.model ?? fallbackModel ?? "модель тандала элек"}</div>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-1.5 text-white/60 transition hover:bg-white/10 hover:text-white"
          aria-label="Жабуу"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      {!participant ? (
        <div className="flex flex-1 items-center justify-center px-6 text-center text-sm text-white/60">
          Тест башталганда бул жерде агент кайсы суроону чечип жатканы, кантип ой жүгүрткөнү жана кайсы вариантты тандаганы көрүнөт.
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          {/* Показатели */}
          <div className="grid grid-cols-4 gap-px bg-white/5 text-center">
            {[
              { label: "Балл", value: participant.score },
              { label: "Туура", value: participant.correctCount },
              { label: "Жооп", value: `${participant.answeredCount}/${questions.length || "—"}` },
              { label: "Орточо", value: avgLatency === null ? "—" : `${(avgLatency / 1000).toFixed(1)}с` },
            ].map((item) => (
              <div key={item.label} className="bg-[#14100d]/80 px-2 py-2.5">
                <div className="font-mono text-lg font-semibold tabular-nums">{item.value}</div>
                <div className="text-[10px] uppercase tracking-wider text-white/45">{item.label}</div>
              </div>
            ))}
          </div>

          {/* Что делает сейчас */}
          {currentNumber !== null && (
            <div className="mx-4 mt-3 flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm">
              <span className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="h-1.5 w-1.5 animate-bounce rounded-full"
                    style={{ background: brand.accent, animationDelay: `${i * 0.15}s` }}
                  />
                ))}
              </span>
              <span>
                №{currentNumber} суроону чечип жатат
              </span>
            </div>
          )}

          {participant.errorMessage && participant.status === "FAILED" && (
            <div className="mx-4 mt-3 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {participant.errorMessage}
            </div>
          )}

          {/* Сетка вопросов */}
          {questions.length > 0 && (
            <div className="px-4 pt-3">
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-white/45">
                <span>Суроолор</span>
                {pinnedQuestion !== null && (
                  <button className="text-white/60 underline-offset-2 hover:underline" onClick={() => setPinnedQuestion(null)}>
                    акыркысына кайтуу
                  </button>
                )}
              </div>
              <div className="grid grid-cols-10 gap-1">
                {questions.map((question) => {
                  const answer = byQuestion.get(question.id);
                  const isCurrent = currentNumber === question.number;
                  const isActive = question.id === activeId;
                  const tone = answer
                    ? answer.errorMessage
                      ? "bg-amber-500/25 text-amber-200"
                      : answer.isCorrect
                        ? "bg-emerald-500/30 text-emerald-100"
                        : "bg-rose-500/30 text-rose-100"
                    : "bg-white/5 text-white/35";
                  return (
                    <button
                      key={question.id}
                      disabled={!answer}
                      onClick={() => setPinnedQuestion(question.id)}
                      title={
                        answer
                          ? `№${question.number}: ${answer.selectedLabel ?? "—"}${answer.correctLabel ? ` (туурасы ${answer.correctLabel})` : ""}`
                          : `№${question.number}`
                      }
                      className={`relative flex h-7 items-center justify-center rounded-md text-[10px] font-semibold tabular-nums transition ${tone} ${
                        isActive ? "ring-2 ring-white/80" : ""
                      } ${isCurrent ? "animate-pulse ring-1 ring-sky-300/70" : ""} ${answer ? "hover:brightness-125" : "cursor-default"}`}
                    >
                      {answer?.selectedLabel ?? question.number}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Разбор выбранного ответа */}
          {activeAnswer ? (
            <AnswerDetail
              answer={activeAnswer}
              questionRef={activeRef}
              accent={brand.accent}
            />
          ) : (
            <div className="px-4 py-8 text-center text-sm text-white/50">
              {currentNumber !== null ? "Биринчи жооп даярдалып жатат…" : "Азырынча жооптор жок"}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}

function AnswerDetail({
  answer,
  questionRef,
  accent,
}: {
  answer: AnswerDto;
  questionRef: QuestionRefDto | null;
  accent: string;
}) {
  const [state, setState] = useState<{ id: number; question: QuestionDetail | null; error: string | null }>({
    id: answer.questionId,
    question: null,
    error: null,
  });

  useEffect(() => {
    let alive = true;
    loadQuestion(answer.questionId)
      .then((question) => alive && setState({ id: answer.questionId, question, error: null }))
      .catch((err: unknown) =>
        alive && setState({ id: answer.questionId, question: null, error: err instanceof Error ? err.message : "Ката" })
      );
    return () => {
      alive = false;
    };
  }, [answer.questionId]);

  const question = state.id === answer.questionId ? state.question : null;
  const error = state.id === answer.questionId ? state.error : null;

  return (
    <div className="space-y-3 px-4 pb-5 pt-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">
          Суроо №{answer.questionNumber}
          {questionRef && <span className="ml-2 text-xs font-normal text-white/45">{questionRef.points} балл</span>}
        </h3>
        <ResultBadge answer={answer} />
      </div>

      {/* Условие */}
      {question ? (
        <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-[13px] leading-relaxed text-white/90">
          {question.readingText && (
            <details className="text-xs text-white/60">
              <summary className="cursor-pointer select-none text-white/70">Окуу тексти</summary>
              <div className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap">{question.readingText}</div>
            </details>
          )}
          {question.questionText && (
            <div className="whitespace-pre-wrap">
              <RichText text={question.questionText} />
            </div>
          )}
          {question.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={question.imageUrl} alt={`Суроо №${answer.questionNumber}`} className="max-h-48 rounded-lg bg-white" />
          )}
          <ul className="space-y-1 pt-1">
            {question.options.map((option) => {
              const chosen = option.label === answer.selectedLabel;
              return (
                <li
                  key={option.id}
                  className={`flex items-start gap-2 rounded-lg px-2 py-1.5 ${
                    option.isCorrect ? "bg-emerald-500/15" : chosen ? "bg-rose-500/15" : ""
                  }`}
                  style={chosen ? { boxShadow: `inset 0 0 0 1.5px ${accent}` } : undefined}
                >
                  <span className="mt-0.5 w-5 shrink-0 font-semibold">{option.label}</span>
                  <span className="min-w-0 flex-1">
                    {option.textValue ? <RichText text={option.textValue} /> : null}
                    {option.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={option.imageUrl} alt={option.label} className="mt-1 max-h-20 rounded bg-white" />
                    )}
                  </span>
                  {chosen && <span className="shrink-0 text-[10px] font-semibold uppercase text-white/70">тандады</span>}
                  {option.isCorrect && <span className="shrink-0 text-emerald-300">✓</span>}
                </li>
              );
            })}
          </ul>
        </div>
      ) : error ? (
        <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/60">Суроону жүктөөдө ката: {error}</div>
      ) : (
        <div className="h-24 animate-pulse rounded-xl bg-white/5" />
      )}

      {/* Рассуждение */}
      <div>
        <div className="mb-1.5 flex items-center gap-2 text-[11px] uppercase tracking-wider text-white/45">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: accent }} />
          Ой жүгүртүү
        </div>
        {answer.reasoning ? (
          <div className="whitespace-pre-wrap rounded-xl border border-white/10 bg-black/30 p-3 text-[13px] leading-relaxed text-white/85">
            <RichText text={answer.reasoning} />
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-white/10 px-3 py-2 text-xs text-white/45">
            Модель түшүндүрмө жазган жок (же бул жооп эски форматта сакталган).
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/55">
        <span>
          Тандады: <b className="text-white/85">{answer.selectedLabel ?? "—"}</b>
        </span>
        <span>
          Туурасы: <b className="text-white/85">{answer.correctLabel ?? "—"}</b>
        </span>
        <span>
          Убакыт: <b className="text-white/85">{formatSeconds(answer.latencyMs)}</b>
        </span>
        <span>
          Балл: <b className="text-white/85">+{answer.pointsEarned}</b>
        </span>
      </div>

      {answer.errorMessage && (
        <div className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">{answer.errorMessage}</div>
      )}
    </div>
  );
}

function ResultBadge({ answer }: { answer: AnswerDto }) {
  if (answer.errorMessage) {
    return <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-200">Ката</span>;
  }
  return answer.isCorrect ? (
    <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-xs font-semibold text-emerald-200">✓ Туура</span>
  ) : (
    <span className="rounded-md bg-rose-500/20 px-2 py-0.5 text-xs font-semibold text-rose-200">✗ Туура эмес</span>
  );
}
