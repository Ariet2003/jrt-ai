"use client";

import Link from "next/link";
import { useState } from "react";
import type { RunSummary, SeatTotals } from "@/lib/runs";
import type { ModelPrice } from "@/lib/ai/pricing";
import { Button, CARD } from "../components/ui/controls";
import PricesPanel from "./PricesPanel";
import { BackLink, PageShell, SeatDot, Stat, StatusPill } from "./ui";
import { formatDateTime, formatDuration, formatTokens, formatUsd, percent } from "./format";
import { approxZhrtScore } from "@/lib/zhrt-score";

export default function RunsList({
  runs,
  error,
  prices,
  defaultPrices,
  models,
}: {
  runs: RunSummary[];
  error: string | null;
  prices: Record<string, ModelPrice>;
  defaultPrices: Record<string, ModelPrice>;
  models: string[];
}) {
  const [pricesOpen, setPricesOpen] = useState(false);

  const totalCost = runs.reduce((sum, r) => sum + r.costUsd, 0);
  const totalTokens = runs.reduce((sum, r) => sum + r.inputTokens + r.outputTokens, 0);
  const totalAnswers = runs.reduce((sum, r) => sum + r.seats.reduce((s, seat) => s + seat.answered, 0), 0);
  const unpriced = runs.reduce((sum, r) => sum + r.unpricedAnswers, 0);

  return (
    <PageShell>
      <BackLink href="/">Класска кайтуу</BackLink>

      <header className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Прогондордун тарыхы</h1>
          <p className="mt-1 text-sm text-white/50">
            Ар бир прогон: моделдердин баллы, туура жооптору, токендери жана чыгымы.
          </p>
        </div>
        <Button onClick={() => setPricesOpen(true)}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Баалар
        </Button>
      </header>

      {error ? (
        <div className={`mt-8 p-6 ${CARD}`}>
          <p className="font-semibold text-rose-300">Маалымат базасынан окулган жок</p>
          <p className="mt-1 break-words font-mono text-xs text-white/50">{error}</p>
          <p className="mt-3 text-sm text-white/60">
            Жаңы талаалар үчүн миграцияны колдонуңуз: <code className="rounded bg-black/40 px-1.5 py-0.5">npx prisma migrate deploy</code>
          </p>
        </div>
      ) : (
        <>
          <section className={`mt-6 grid grid-cols-2 gap-4 p-5 sm:grid-cols-4 ${CARD}`}>
            <Stat label="Прогондор" value={runs.length} />
            <Stat label="Жооптор" value={totalAnswers} />
            <Stat label="Токендер" value={formatTokens(totalTokens)} />
            <Stat
              label="Жалпы чыгым"
              value={formatUsd(totalCost)}
              hint={unpriced > 0 ? `${unpriced} жооптун баасы белгисиз` : undefined}
            />
          </section>

          {runs.length === 0 ? (
            <div className={`mt-6 p-10 text-center ${CARD}`}>
              <p className="text-lg font-semibold">Азырынча прогон жок</p>
              <p className="mt-1 text-sm text-white/50">Класста тестти баштаңыз, ал ушул жерде көрүнөт.</p>
            </div>
          ) : (
            <ul className="mt-6 space-y-3">
              {runs.map((run) => (
                <li key={run.id}>
                  <RunCard run={run} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {pricesOpen && (
        <PricesPanel prices={prices} defaultPrices={defaultPrices} models={models} onClose={() => setPricesOpen(false)} />
      )}
    </PageShell>
  );
}

function RunCard({ run }: { run: RunSummary }) {
  const best = Math.max(0, ...run.seats.map((s) => s.score));

  return (
    <Link
      href={`/runs/${run.id}`}
      className={`group block p-4 transition hover:border-amber-400/30 hover:bg-white/[0.055] sm:p-5 ${CARD}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-base font-semibold">Прогон №{run.id}</span>
        <StatusPill status={run.status} />
        <span className="text-sm text-white/45">{formatDateTime(run.startedAt)}</span>
        <span className="text-sm text-white/35">· {formatDuration(run.startedAt, run.finishedAt)}</span>
        <span className="ml-auto flex items-center gap-4 text-sm">
          <span className="text-white/45">
            {run.subjectsStarted}/{run.subjectsTotal} предмет
          </span>
          <span className="text-white/45">{formatTokens(run.inputTokens + run.outputTokens)} токен</span>
          <span className="font-mono font-semibold tabular-nums text-amber-200">
            {formatUsd(run.costUsd)}
            {run.unpricedAnswers > 0 && <span className="text-white/40">+?</span>}
          </span>
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-white/30 transition group-hover:translate-x-0.5 group-hover:text-white/70" fill="none" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </span>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {run.seats.map((seat) => (
          <SeatChip key={seat.provider} seat={seat} leader={best > 0 && seat.score === best} totalPoints={run.totalPoints} />
        ))}
      </div>
    </Link>
  );
}

function SeatChip({ seat, leader, totalPoints }: { seat: SeatTotals; leader: boolean; totalPoints: number }) {
  const zhrt = approxZhrtScore(seat.score, totalPoints);
  return (
    <div
      className={`rounded-xl border px-3 py-2.5 ${
        leader ? "border-amber-400/40 bg-amber-400/[0.07]" : "border-white/[0.06] bg-black/20"
      }`}
    >
      <div className="flex items-center gap-2">
        <SeatDot provider={seat.provider} />
        <span className="truncate text-sm font-semibold">{seat.displayName}</span>
        {leader && <span className="rounded bg-amber-400 px-1.5 text-[10px] font-bold text-black">1</span>}
        <span className="ml-auto font-mono text-base font-semibold tabular-nums">
          {seat.score}
          <span className="text-xs text-white/35">/{totalPoints}</span>
        </span>
      </div>
      <div className="mt-1 flex items-center gap-2 text-[11px] text-white/45">
        <span className="tabular-nums">
          {seat.correct}/{seat.answered} туура · {percent(seat.correct, seat.answered)}
        </span>
        <span className="ml-auto font-mono tabular-nums text-white/60">
          {formatUsd(seat.costUsd)}
          {seat.unpricedAnswers > 0 && "+?"}
        </span>
      </div>
      <div className="mt-0.5 flex items-center gap-2 text-[10px]">
        <span className="truncate font-mono text-white/30">{seat.models.join(", ")}</span>
        {zhrt !== null && (
          <span className="ml-auto shrink-0 text-white/50" title="Болжолдуу ЖРТ баллы: расмий формула жарыяланган эмес">
            ≈ ЖРТ <span className="font-mono font-semibold tabular-nums text-amber-200/90">{zhrt}</span> · болжол
          </span>
        )}
      </div>
    </div>
  );
}
