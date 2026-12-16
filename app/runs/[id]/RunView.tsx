"use client";

import { useMemo, useState } from "react";
import type { RunAnswer, RunDetail, RunQuestion, RunSubject, SeatTotals } from "@/lib/runs";
import RichText from "../../components/exam/RichText";
import { brandFor } from "../../components/classroom/brand";
import { SECTION_SHORT } from "../../components/classroom/leaderboard";
import { SUBJECTS } from "@/lib/test-config";
import { ZHRT_APPROX_NOTE, ZHRT_MAX_SCORE, ZHRT_THRESHOLD, approxZhrtScore } from "@/lib/zhrt-score";
import { CARD } from "../../components/ui/controls";
import { BackLink, PageShell, SeatDot, Stat, StatusPill } from "../ui";
import {
  formatDateTime,
  formatDuration,
  formatSeconds,
  formatTime,
  formatTokens,
  formatUsd,
  percent,
} from "../format";

/** Короткие названия предметов для вкладок */
const SHORT_TITLES: Record<string, string> = {
  MAT1: "Математика 1",
  MAT2: "Математика 2",
  ANALOGY: "Окшоштуктар",
  READING_COMPREHENSION: "Окуу",
  GRAMMAR: "Грамматика",
};

type Filter = "all" | "split" | "allWrong" | "errors";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Баары" },
  { key: "split", label: "Жооптору ар башка" },
  { key: "allWrong", label: "Баары ката" },
  { key: "errors", label: "Техникалык ката" },
];

function matches(question: RunQuestion, filter: Filter, providers: string[]): boolean {
  const answers = providers.map((p) => question.answers[p]).filter((a): a is RunAnswer => Boolean(a));
  switch (filter) {
    case "all":
      return true;
    case "split": {
      const labels = new Set(answers.map((a) => a.selectedLabel ?? "—"));
      return answers.length > 1 && labels.size > 1;
    }
    case "allWrong":
      return answers.length > 0 && answers.every((a) => !a.isCorrect);
    case "errors":
      return answers.some((a) => a.errorMessage);
  }
}

export default function RunView({ detail }: { detail: RunDetail }) {
  const { run, subjects } = detail;
  const [subjectIndex, setSubjectIndex] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<number | null>(null);

  const providers = run.seats.map((s) => s.provider);
  const subject: RunSubject | undefined = subjects[subjectIndex];

  // Среднее время ответа каждой модели за весь прогон
  const avgLatency = useMemo(() => {
    const sums = new Map<string, { total: number; count: number }>();
    for (const s of subjects) {
      for (const q of s.questions) {
        for (const [provider, a] of Object.entries(q.answers)) {
          if (a.latencyMs === null) continue;
          const cur = sums.get(provider) ?? { total: 0, count: 0 };
          cur.total += a.latencyMs;
          cur.count += 1;
          sums.set(provider, cur);
        }
      }
    }
    return new Map([...sums].map(([p, v]) => [p, v.total / v.count]));
  }, [subjects]);

  const visible = useMemo(
    () => (subject ? subject.questions.filter((q) => matches(q, filter, providers)) : []),
    [subject, filter, providers]
  );

  const ranking = [...run.seats].sort((a, b) => b.score - a.score || b.correct - a.correct);
  const rankOf = (seat: SeatTotals) =>
    ranking.findIndex((s) => s.score === seat.score && s.correct === seat.correct) + 1;
  const anyAnswers = run.seats.some((s) => s.answered > 0);
  const answers = run.seats.reduce((sum, s) => sum + s.answered, 0);

  // Баллы каждой модели по пяти предметам (null — предмет в прогоне не начат)
  const sectionsOf = (provider: string): SectionScore[] =>
    SUBJECTS.map((s) => {
      const started = subjects.find((x) => x.questionType === s.questionType);
      const seat = started?.seats.find((x) => x.provider === provider);
      return {
        key: s.questionType,
        short: SECTION_SHORT[s.questionType] ?? s.title,
        title: s.title,
        score: started ? (seat?.score ?? 0) : null,
        total: started?.totalPoints ?? 0,
      };
    });

  return (
    <PageShell>
      <BackLink href="/runs">Бардык прогондор</BackLink>

      {/* Шапка */}
      <header className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Прогон №{run.id}</h1>
        <StatusPill status={run.status} />
        <span className="w-full text-sm text-white/50 sm:w-auto">
          {formatDateTime(run.startedAt)} · {formatDuration(run.startedAt, run.finishedAt)}
        </span>
      </header>

      <section className={`mt-5 grid grid-cols-2 gap-4 p-5 sm:grid-cols-4 ${CARD}`}>
        <Stat label="Предметтер" value={`${run.subjectsStarted}/${run.subjectsTotal}`} hint={`${run.totalQuestions} суроо`} />
        <Stat label="Жооптор" value={answers} hint="4 моделдин баары" />
        <Stat
          label="Токендер"
          value={formatTokens(run.inputTokens + run.outputTokens)}
          hint={`${formatTokens(run.inputTokens)} кирүү · ${formatTokens(run.outputTokens)} чыгуу`}
        />
        <Stat
          label="Чыгым"
          value={formatUsd(run.costUsd)}
          hint={run.unpricedAnswers > 0 ? `${run.unpricedAnswers} жооптун баасы белгисиз` : "АКШ доллары"}
        />
      </section>

      {detail.unpricedModels.length > 0 && (
        <p className="mt-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-4 py-2.5 text-sm text-amber-100/80">
          Бул моделдердин баасы жазылган эмес, ошондуктан алардын чыгымы эсептелген жок:{" "}
          <span className="font-mono">{detail.unpricedModels.join(", ")}</span>. Бааны «Тарых» барагындагы «Баалар»
          терезесинен кошсоңуз болот.
        </p>
      )}

      {/* Итоги по моделям */}
      <section className="mt-6">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-white/45">Моделдер</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {run.seats.map((seat) => (
            <SeatCard
              key={seat.provider}
              seat={seat}
              rank={anyAnswers ? rankOf(seat) : null}
              totalPoints={run.totalPoints}
              avgLatency={avgLatency.get(seat.provider) ?? null}
              sections={sectionsOf(seat.provider)}
            />
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-white/45">
          <span className="font-semibold text-white/60">≈ ЖРТ балл — болжол.</span> {ZHRT_APPROX_NOTE}
          {run.subjectsStarted < run.subjectsTotal &&
            ` Бул прогондо ${run.subjectsTotal} бөлүмдүн ${run.subjectsStarted} бөлүмү гана бар, ошондуктан балл ошол бөлүмдөр боюнча эсептелди.`}
        </p>
      </section>

      {/* Предметы */}
      {subjects.length > 0 && subject ? (
        <section className="mt-8">
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {subjects.map((s, i) => {
              const active = i === subjectIndex;
              return (
                <button
                  key={s.sessionId}
                  type="button"
                  onClick={() => {
                    setSubjectIndex(i);
                    setOpen(null);
                  }}
                  className={`shrink-0 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-gradient-to-r from-amber-400 to-orange-500 text-black shadow-lg shadow-orange-950/40"
                      : "border border-white/10 bg-white/[0.04] text-white/70 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {SHORT_TITLES[s.questionType] ?? s.title}
                </button>
              );
            })}
          </div>

          <SubjectSummary subject={subject} />

          <div className="mt-5 flex flex-wrap items-center gap-1.5">
            {FILTERS.map((f) => {
              const count = subject.questions.filter((q) => matches(q, f.key, providers)).length;
              const active = filter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFilter(f.key)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    active ? "bg-white text-black" : "bg-white/[0.06] text-white/65 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {f.label} <span className={active ? "text-black/50" : "text-white/35"}>{count}</span>
                </button>
              );
            })}
          </div>

          {/* Таблица вопросов */}
          <div className={`mt-3 overflow-hidden ${CARD}`}>
            <div className="hidden grid-cols-[56px_minmax(0,1fr)_repeat(4,minmax(0,92px))] items-center gap-2 border-b border-white/[0.06] px-4 py-2.5 text-[11px] font-medium uppercase tracking-wider text-white/40 md:grid">
              <span>№</span>
              <span>Суроо</span>
              {subject.seats.map((seat) => (
                <span key={seat.provider} className="flex items-center justify-center gap-1.5 truncate normal-case tracking-normal">
                  <SeatDot provider={seat.provider} className="h-2 w-2" />
                  <span className="truncate">{seat.displayName}</span>
                </span>
              ))}
            </div>

            {visible.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-white/45">Бул чыпкага туура келген суроо жок.</p>
            ) : (
              <ul className="divide-y divide-white/[0.05]">
                {visible.map((q) => (
                  <QuestionRow
                    key={q.id}
                    question={q}
                    seats={subject.seats}
                    open={open === q.id}
                    onToggle={() => setOpen(open === q.id ? null : q.id)}
                    readingText={q.readingTextId !== null ? detail.readingTexts[q.readingTextId] ?? null : null}
                  />
                ))}
              </ul>
            )}
          </div>
        </section>
      ) : (
        <div className={`mt-8 p-10 text-center text-sm text-white/50 ${CARD}`}>Бул прогондо бир да предмет башталган эмес.</div>
      )}
    </PageShell>
  );
}

interface SectionScore {
  key: string;
  short: string;
  title: string;
  score: number | null;
  total: number;
}

function SeatCard({
  seat,
  rank,
  totalPoints,
  avgLatency,
  sections,
}: {
  seat: SeatTotals;
  rank: number | null;
  totalPoints: number;
  avgLatency: number | null;
  sections: SectionScore[];
}) {
  const brand = brandFor(seat.provider);
  const accuracy = seat.answered > 0 ? seat.correct / seat.answered : 0;
  const zhrt = approxZhrtScore(seat.score, totalPoints);
  return (
    <div className={`relative overflow-hidden p-4 ${CARD} ${rank === 1 ? "border-amber-400/40" : ""}`}>
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: brand.accent }} />
      <div className="flex items-center gap-2">
        {rank !== null && (
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
              rank === 1 ? "bg-amber-400 text-black" : "bg-white/10 text-white/70"
            }`}
          >
            {rank}
          </span>
        )}
        <span className="truncate font-semibold">{seat.displayName}</span>
        <span className="ml-auto font-mono text-2xl font-semibold tabular-nums">
          {seat.score}
          <span className="text-sm text-white/35">/{totalPoints}</span>
        </span>
      </div>
      <div className="mt-0.5 truncate font-mono text-[11px] text-white/35">{seat.models.join(", ") || "—"}</div>

      {/* Болжолдуу ЖРТ баллы и босого балл */}
      <div className="mt-3 rounded-xl bg-black/20 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-white/45">≈ ЖРТ балл</span>
          <span className="rounded bg-white/10 px-1.5 py-px text-[10px] text-white/55">болжол</span>
          <span className="ml-auto font-mono text-lg font-semibold tabular-nums text-amber-200">
            {zhrt ?? "—"}
            <span className="text-xs text-white/35">/{ZHRT_MAX_SCORE}</span>
          </span>
        </div>
        <div className="relative mt-1.5 h-1.5 rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-amber-300/80"
            style={{ width: `${zhrt !== null ? Math.round((zhrt / ZHRT_MAX_SCORE) * 100) : 0}%` }}
          />
          <span
            className="absolute -top-0.5 h-2.5 w-0.5 rounded-full bg-white/70"
            style={{ left: `${(ZHRT_THRESHOLD / ZHRT_MAX_SCORE) * 100}%` }}
            title={`Босого балл: ${ZHRT_THRESHOLD}`}
          />
        </div>
        <div className="mt-1 text-[10px] text-white/40">Босого балл {ZHRT_THRESHOLD}</div>
      </div>

      {/* Баллы по предметам без пересчета */}
      <div className="mt-2 grid grid-cols-5 gap-1">
        {sections.map((s) => (
          <div key={s.key} title={s.title} className="rounded-lg bg-white/[0.04] px-1 py-1 text-center">
            <div className="truncate text-[9px] font-medium uppercase tracking-wide text-white/40">{s.short}</div>
            <div className={`font-mono text-xs font-semibold tabular-nums ${s.score === null ? "text-white/25" : ""}`}>
              {s.score === null ? "—" : s.score}
              {s.score !== null && <span className="text-[9px] text-white/35">/{s.total}</span>}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full" style={{ width: `${Math.round(accuracy * 100)}%`, background: brand.accent }} />
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
        <dt className="text-white/45">Туура</dt>
        <dd className="text-right tabular-nums">
          {seat.correct}/{seat.answered} · {percent(seat.correct, seat.answered)}
        </dd>
        <dt className="text-white/45">Орточо убакыт</dt>
        <dd className="text-right tabular-nums">{formatSeconds(avgLatency)}</dd>
        <dt className="text-white/45">Токендер</dt>
        <dd className="text-right tabular-nums">
          {formatTokens(seat.inputTokens)} / {formatTokens(seat.outputTokens)}
        </dd>
        <dt className="text-white/45">Чыгым</dt>
        <dd className="text-right font-mono font-semibold tabular-nums text-amber-200">
          {formatUsd(seat.costUsd)}
          {seat.unpricedAnswers > 0 && <span className="text-white/40">+?</span>}
        </dd>
      </dl>
    </div>
  );
}

function SubjectSummary({ subject }: { subject: RunSubject }) {
  return (
    <div className={`mt-3 p-4 ${CARD}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="font-semibold">{subject.title}</h3>
        <StatusPill status={subject.status} />
        <span className="text-sm text-white/45">
          {formatTime(subject.startedAt)} · {formatDuration(subject.startedAt, subject.finishedAt)} ·{" "}
          {Math.round(subject.durationSec / 60)} мүн лимит
        </span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {subject.seats.map((seat) => (
          <div key={seat.provider} className="rounded-xl bg-black/20 px-3 py-2">
            <div className="flex items-center gap-2 text-sm">
              <SeatDot provider={seat.provider} className="h-2 w-2" />
              <span className="truncate font-medium">{seat.displayName}</span>
              <span className="ml-auto font-mono font-semibold tabular-nums">
                {seat.score}
                <span className="text-xs text-white/35">/{subject.totalPoints}</span>
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-white/45">
              <span className="tabular-nums">
                {seat.correct}/{seat.answered} туура
              </span>
              <StatusPill status={seat.status} />
              <span className="ml-auto font-mono tabular-nums text-white/60">
                {formatUsd(seat.costUsd)}
                {seat.unpricedAnswers > 0 && "+?"}
              </span>
            </div>
            {seat.errorMessage && <p className="mt-1 line-clamp-2 text-[11px] text-rose-300/80">{seat.errorMessage}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Первая строка вопроса без формул, для превью в таблице */
function preview(question: RunQuestion): string {
  const text = (question.questionText ?? "").replace(/\$+/g, "").replace(/\s+/g, " ").trim();
  if (text) return text;
  if (question.imageUrl) return "Сүрөт менен суроо";
  return "Суроонун тексти жок";
}

function AnswerBadge({ answer }: { answer: RunAnswer | undefined }) {
  if (!answer) {
    return <span className="text-xs text-white/25">жооп жок</span>;
  }
  if (answer.errorMessage && answer.selectedLabel === null) {
    return <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-200">ката</span>;
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${
        answer.isCorrect ? "bg-emerald-500/15 text-emerald-200" : "bg-rose-500/15 text-rose-200"
      }`}
    >
      {answer.selectedLabel ?? "—"} {answer.isCorrect ? "✓" : "✗"}
    </span>
  );
}

function QuestionRow({
  question,
  seats,
  open,
  onToggle,
  readingText,
}: {
  question: RunQuestion;
  seats: SeatTotals[];
  open: boolean;
  onToggle: () => void;
  readingText: string | null;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`grid w-full grid-cols-[44px_minmax(0,1fr)] items-center gap-2 px-4 py-3 text-left transition hover:bg-white/[0.03] md:grid-cols-[56px_minmax(0,1fr)_repeat(4,minmax(0,92px))] ${
          open ? "bg-white/[0.04]" : ""
        }`}
      >
        <span className="font-mono text-sm font-semibold tabular-nums text-white/70">{question.number}</span>
        <span className="min-w-0">
          <span className="block truncate text-sm text-white/85">{preview(question)}</span>
          <span className="text-[11px] text-white/35">
            Туура жооп: <span className="font-semibold text-emerald-300/80">{question.correctLabel ?? "—"}</span> ·{" "}
            {question.points} балл
          </span>
        </span>
        {/* На телефоне ответы под вопросом, на компьютере в колонках */}
        <span className="col-span-2 flex flex-wrap gap-1.5 md:hidden">
          {seats.map((seat) => (
            <span key={seat.provider} className="flex items-center gap-1">
              <SeatDot provider={seat.provider} className="h-1.5 w-1.5" />
              <AnswerBadge answer={question.answers[seat.provider]} />
            </span>
          ))}
        </span>
        {seats.map((seat) => (
          <span key={seat.provider} className="hidden flex-col items-center gap-0.5 md:flex">
            <AnswerBadge answer={question.answers[seat.provider]} />
            <span className="text-[10px] tabular-nums text-white/30">
              {formatSeconds(question.answers[seat.provider]?.latencyMs ?? null)}
            </span>
          </span>
        ))}
      </button>

      {open && <QuestionDetail question={question} seats={seats} readingText={readingText} />}
    </li>
  );
}

function Picture({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} loading="lazy" className={`rounded-lg bg-white p-1.5 ${className}`} />
  );
}

function QuestionDetail({
  question,
  seats,
  readingText,
}: {
  question: RunQuestion;
  seats: SeatTotals[];
  readingText: string | null;
}) {
  const [showReading, setShowReading] = useState(false);
  return (
    <div className="border-t border-white/[0.05] bg-black/20 px-4 py-5 sm:px-6">
      {readingText && (
        <div className="mb-4">
          <button
            type="button"
            onClick={() => setShowReading((v) => !v)}
            className="text-xs font-semibold text-amber-200/80 hover:text-amber-200"
          >
            {showReading ? "Текстти жашыруу" : "Окуу текстин көрсөтүү"}
          </button>
          {showReading && (
            <div className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl bg-white/[0.03] p-4 text-sm leading-relaxed text-white/75">
              <RichText text={readingText} singleStar="bold" />
            </div>
          )}
        </div>
      )}

      {question.questionText && (
        <div className="text-[15px] leading-relaxed text-white/90">
          <RichText text={question.questionText} />
        </div>
      )}
      {question.imageUrl && <Picture src={question.imageUrl} alt={`${question.number}-суроо`} className="mt-3 max-h-72 max-w-full" />}

      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {question.options.map((option) => {
          const pickedBy = seats.filter((s) => question.answers[s.provider]?.selectedLabel === option.label);
          return (
            <li
              key={option.label}
              className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 text-sm ${
                option.isCorrect ? "border-emerald-400/35 bg-emerald-400/[0.07]" : "border-white/[0.06] bg-white/[0.02]"
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                  option.isCorrect ? "bg-emerald-400 text-black" : "bg-white/[0.08] text-white"
                }`}
              >
                {option.label}
              </span>
              <span className="min-w-0 flex-1 pt-0.5">
                {option.textValue && <RichText text={option.textValue} />}
                {option.imageUrl && <Picture src={option.imageUrl} alt={`${option.label} варианты`} className="mt-1 max-h-40 max-w-full" />}
                {!option.textValue && !option.imageUrl && <span className="text-white/35">—</span>}
              </span>
              {pickedBy.length > 0 && (
                <span className="flex shrink-0 items-center gap-1 pt-1" title={pickedBy.map((s) => s.displayName).join(", ")}>
                  {pickedBy.map((s) => (
                    <SeatDot key={s.provider} provider={s.provider} className="h-2 w-2" />
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-5 grid gap-3 lg:grid-cols-2">
        {seats.map((seat) => (
          <AnswerPanel key={seat.provider} seat={seat} answer={question.answers[seat.provider]} />
        ))}
      </div>
    </div>
  );
}

function AnswerPanel({ seat, answer }: { seat: SeatTotals; answer: RunAnswer | undefined }) {
  const [raw, setRaw] = useState<{ status: "idle" | "loading" | "ready" | "error"; text?: string }>({ status: "idle" });
  const brand = brandFor(seat.provider);

  const loadRaw = async () => {
    if (!answer) return;
    if (raw.status === "ready") {
      setRaw({ status: "idle" });
      return;
    }
    setRaw({ status: "loading" });
    try {
      const response = await fetch(`/api/runs/answers/${answer.id}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.details || data.error);
      setRaw({ status: "ready", text: data.rawResponse ?? "" });
    } catch (e) {
      setRaw({ status: "error", text: e instanceof Error ? e.message : "Ката" });
    }
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/[0.07] bg-[#14100d]/80 p-4">
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: brand.accent }} />
      <div className="flex flex-wrap items-center gap-2 pl-1">
        <span className="font-semibold">{seat.displayName}</span>
        <span className="truncate font-mono text-[11px] text-white/35">{seat.models.join(", ")}</span>
        <span className="ml-auto">
          <AnswerBadge answer={answer} />
        </span>
      </div>

      {answer ? (
        <>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 pl-1 text-[11px] text-white/45">
            <span>Убакыт: <span className="text-white/75 tabular-nums">{formatSeconds(answer.latencyMs)}</span></span>
            <span>
              Токендер:{" "}
              <span className="text-white/75 tabular-nums">
                {formatTokens(answer.inputTokens)} / {formatTokens(answer.outputTokens)}
              </span>
            </span>
            <span>Баасы: <span className="font-mono text-amber-200/90 tabular-nums">{formatUsd(answer.costUsd)}</span></span>
            <span>Балл: <span className="text-white/75 tabular-nums">{answer.pointsEarned}</span></span>
            <span>{formatTime(answer.createdAt)}</span>
          </div>

          {answer.errorMessage && (
            <p className="mt-3 break-words rounded-lg bg-amber-500/10 px-3 py-2 font-mono text-xs text-amber-200/90">
              {answer.errorMessage}
            </p>
          )}

          <div className="mt-3 pl-1">
            <div className="text-[11px] font-medium uppercase tracking-wider text-white/40">Ой жүгүртүүсү</div>
            {answer.reasoning ? (
              <div className="mt-1 max-h-80 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-white/80">
                <RichText text={answer.reasoning} />
              </div>
            ) : (
              <p className="mt-1 text-sm text-white/35">Сакталган эмес</p>
            )}
          </div>

          <button
            type="button"
            onClick={loadRaw}
            className="mt-3 ml-1 text-xs font-semibold text-white/45 transition hover:text-white"
          >
            {raw.status === "ready" ? "Толук жоопту жашыруу" : raw.status === "loading" ? "Жүктөлүүдө…" : "Толук жоопту көрүү"}
          </button>
          {raw.status === "ready" && (
            <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-black/40 p-3 font-mono text-xs text-white/70">
              {raw.text || "—"}
            </pre>
          )}
          {raw.status === "error" && <p className="mt-2 text-xs text-rose-300">{raw.text}</p>}
        </>
      ) : (
        <p className="mt-3 pl-1 text-sm text-white/40">Бул суроого жооп берилген жок (убакыт бүттү же предмет токтоду).</p>
      )}
    </div>
  );
}
