"use client";

import { SUBJECTS } from "@/lib/test-config";
import { SEAT_ORDER, brandFor, type ProviderKey } from "../classroom/brand";
import type { ParticipantDto, RunStatus } from "./dto";

const STATUS_TEXT: Record<RunStatus, string> = {
  PENDING: "Күтүүдө",
  RUNNING: "Чечип жатат",
  COMPLETED: "Бүттү",
  TIMEOUT: "Убакыт бүттү",
  FAILED: "Ката",
};

const STATUS_DOT: Record<RunStatus, string> = {
  PENDING: "bg-white/40",
  RUNNING: "bg-sky-400 animate-pulse",
  COMPLETED: "bg-emerald-400",
  TIMEOUT: "bg-amber-400",
  FAILED: "bg-rose-400",
};

export const GLASS = "border border-white/10 bg-[#14100d]/75 text-white shadow-2xl backdrop-blur-xl";

// ------------------------------------------------------------
// Логотип в левом верхнем углу
// ------------------------------------------------------------

export function BrandMark({ names }: { names: string[] }) {
  return (
    <div className={`pointer-events-auto hidden items-center gap-3 rounded-2xl px-3.5 py-2.5 md:flex ${GLASS}`}>
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 text-sm font-black text-black">
        ЖРТ
      </div>
      <div className="leading-tight">
        <div className="text-sm font-semibold">Нейросеттер ЖРТ тапшырат</div>
        <div className="max-w-[260px] truncate text-[11px] text-white/50">{names.join(" · ")}</div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Пять предметов экзамена
// ------------------------------------------------------------

export function SubjectStepper({
  currentType,
  currentDone,
}: {
  /** Предмет текущей (или последней) сессии; null — экзамен не начат */
  currentType: string | null;
  /** Текущий предмет уже закрыт */
  currentDone: boolean;
}) {
  const currentIndex = currentType ? SUBJECTS.findIndex((s) => s.questionType === currentType) : -1;

  return (
    <ol className="flex items-center gap-1">
      {SUBJECTS.map((subject, index) => {
        const done = index < currentIndex || (index === currentIndex && currentDone);
        const active = index === currentIndex && !currentDone;
        return (
          <li key={subject.questionType} className="flex items-center gap-1" title={`${subject.title} · ${subject.durationMin} мүн`}>
            {index > 0 && <span className={`h-px w-3 sm:w-5 ${done || active ? "bg-amber-400/70" : "bg-white/15"}`} />}
            <span
              className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums transition ${
                active
                  ? "bg-amber-400 text-black shadow-[0_0_12px_rgba(251,191,36,0.6)]"
                  : done
                    ? "bg-amber-400/20 text-amber-200"
                    : "bg-white/10 text-white/45"
              }`}
            >
              {done ? "✓" : index + 1}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

// ------------------------------------------------------------
// Табло: четыре карточки участников внизу экрана
// ------------------------------------------------------------

export function Scoreboard({
  participants,
  totalQuestions,
  currentQuestion,
  selected,
  onSelect,
}: {
  participants: ParticipantDto[];
  totalQuestions: number;
  currentQuestion: Record<number, number | null>;
  selected: string | null;
  onSelect: (provider: string) => void;
}) {
  // Место считаем по баллам, при равенстве — по числу верных ответов
  const ranking = [...participants].sort((a, b) => b.score - a.score || b.correctCount - a.correctCount);
  const rankOf = (participant: ParticipantDto) => {
    const leader = ranking.findIndex((p) => p.score === participant.score && p.correctCount === participant.correctCount);
    return leader + 1;
  };
  const anyScore = participants.some((p) => p.answeredCount > 0);
  // Карточки в том же порядке, как агенты сидят в классе слева направо
  const seatIndex = (provider: string) => {
    const index = SEAT_ORDER.indexOf(provider as ProviderKey);
    return index === -1 ? SEAT_ORDER.length : index;
  };
  const bySeat = [...participants].sort((a, b) => seatIndex(a.provider) - seatIndex(b.provider));

  return (
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {bySeat.map((participant) => {
        const brand = brandFor(participant.provider);
        const progress = totalQuestions > 0 ? Math.min(100, (participant.answeredCount / totalQuestions) * 100) : 0;
        const current = currentQuestion[participant.id] ?? null;
        const last = participant.answers.reduce<ParticipantDto["answers"][number] | null>(
          (best, a) => (!best || a.questionNumber > best.questionNumber ? a : best),
          null
        );
        const isSelected = selected === participant.provider;
        const rank = rankOf(participant);

        return (
          <button
            key={participant.id}
            onClick={() => onSelect(participant.provider)}
            className={`pointer-events-auto group relative overflow-hidden rounded-xl p-2.5 text-left transition hover:bg-[#1d1713]/85 sm:p-3 ${GLASS} ${
              isSelected ? `ring-2 ${brand.ui.ring}` : ""
            }`}
          >
            <span className="absolute inset-y-0 left-0 w-1" style={{ background: brand.accent }} />
            <div className="flex items-center gap-2 pl-1.5">
              {anyScore && (
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-bold ${
                    rank === 1 ? "bg-amber-400 text-black" : "bg-white/10 text-white/70"
                  }`}
                >
                  {rank}
                </span>
              )}
              <span className="truncate text-sm font-semibold">{participant.displayName}</span>
              <span className="ml-auto font-mono text-base font-semibold tabular-nums sm:text-lg">{participant.score}</span>
            </div>

            <div className="mt-0.5 flex items-center gap-1.5 pl-1.5 text-[11px] text-white/50">
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT[participant.status]}`} />
              <span className="truncate">
                {participant.status === "RUNNING" && current !== null
                  ? `№${current} чечип жатат`
                  : STATUS_TEXT[participant.status]}
              </span>
              <span className="ml-auto hidden shrink-0 truncate font-mono text-[10px] text-white/35 sm:inline">
                {participant.model}
              </span>
            </div>

            <div className="mt-2 ml-1.5 h-1 overflow-hidden rounded-full bg-white/10">
              <div className={`h-full rounded-full bg-gradient-to-r ${brand.ui.bar} transition-all duration-500`} style={{ width: `${progress}%` }} />
            </div>

            <div className="mt-1.5 flex items-center justify-between pl-1.5 text-[11px] text-white/55">
              <span className="tabular-nums">
                {participant.answeredCount}/{totalQuestions || "—"} · {participant.correctCount} туура
              </span>
              {last && (
                <span
                  className={`rounded px-1.5 py-px font-semibold ${
                    last.errorMessage
                      ? "bg-amber-500/20 text-amber-200"
                      : last.isCorrect
                        ? "bg-emerald-500/20 text-emerald-200"
                        : "bg-rose-500/20 text-rose-200"
                  }`}
                >
                  №{last.questionNumber} {last.errorMessage ? "ката" : `${last.selectedLabel ?? "—"} ${last.isCorrect ? "✓" : "✗"}`}
                </span>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------
// Кнопки камеры и подсказка управления
// ------------------------------------------------------------

export function CameraControls({ onOverview }: { onOverview: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <button
        onClick={onOverview}
        className={`pointer-events-auto flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition hover:bg-[#1d1713]/85 ${GLASS}`}
        title="Доскага, баштапкы орунга кайтуу"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 12a9 9 0 1 0 3-6.7M3 4v4h4" />
        </svg>
        Жалпы көрүнүш
      </button>
      <div className={`hidden rounded-xl px-3 py-2 text-[11px] text-white/55 lg:block ${GLASS}`}>
        Сүйрөө — тегеректи кароо · дөңгөлөк же эки манжа — алдыга, артка · WASD — басуу · агентти басыңыз — анын жооптору
      </div>
    </div>
  );
}
