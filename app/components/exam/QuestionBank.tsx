"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { OPTION_LABELS, SUBJECTS } from "@/lib/test-config";
import RichText from "./RichText";
import { CARD, CloseIcon, IconButton, PANEL, Switch } from "../ui/controls";

// ------------------------------------------------------------
// Типы ответа /api/questions?type=…
// ------------------------------------------------------------

interface BankOption {
  id: number;
  textValue: string | null;
  imageUrl: string | null;
  isCorrect: boolean;
}

interface BankQuestion {
  id: number;
  questionText: string | null;
  imageUrl: string | null;
  questionType: string;
  points: number;
  options: BankOption[];
  readingText: { id: number; text: string } | null;
}

type Loaded =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; questions: BankQuestion[] };

/** Короткие названия разделов для вкладок */
const SHORT_TITLES: Record<string, string> = {
  MAT1: "Математика 1",
  MAT2: "Математика 2",
  ANALOGY: "Окшоштуктар",
  READING_COMPREHENSION: "Окуу",
  GRAMMAR: "Грамматика",
};

/** В Математике 1 сравнивают две колонки, варианты ответа всегда одни и те же */
const MAT1_KEY = [
  "А тилкесиндеги чоңдук чоң",
  "Б тилкесиндеги чоңдук чоң",
  "Чоңдуктар барабар",
  "Маалымат жетишсиз",
];

interface Section {
  /** Текст для чтения, общий для группы вопросов (только «Окуу») */
  passage: { id: number; text: string; index: number } | null;
  items: { question: BankQuestion; number: number }[];
}

function sortOptions(options: BankOption[]): BankOption[] {
  return [...options].sort((a, b) => a.id - b.id);
}

function correctLabels(question: BankQuestion): string {
  return (
    sortOptions(question.options)
      .map((option, index) => (option.isCorrect ? OPTION_LABELS[index] ?? String(index + 1) : null))
      .filter(Boolean)
      .join(", ") || "белгиленген эмес"
  );
}

/** Метка уже написана в самом варианте («А) …») — не дублируем */
function hasOwnLabel(text: string | null): boolean {
  return !!text && /^\s*\(?[АБВГДABCDE][).]/.test(text);
}

function buildSections(questions: BankQuestion[], grouped: boolean): Section[] {
  if (!grouped) {
    return [{ passage: null, items: questions.map((question, i) => ({ question, number: i + 1 })) }];
  }
  const sections: Section[] = [];
  const byText = new Map<number, Section>();
  questions.forEach((question, i) => {
    const item = { question, number: i + 1 };
    const text = question.readingText;
    if (!text) {
      sections.push({ passage: null, items: [item] });
      return;
    }
    let section = byText.get(text.id);
    if (!section) {
      section = { passage: { id: text.id, text: text.text, index: byText.size + 1 }, items: [] };
      byText.set(text.id, section);
      sections.push(section);
    }
    section.items.push(item);
  });
  return sections;
}

// ------------------------------------------------------------
// Окно банка вопросов
// ------------------------------------------------------------

export default function QuestionBank({
  open,
  initialType,
  onClose,
}: {
  open: boolean;
  initialType?: string;
  onClose: () => void;
}) {
  const [active, setActive] = useState(initialType ?? SUBJECTS[0].questionType);
  const [cache, setCache] = useState<Record<string, Loaded>>({});
  const [showAnswers, setShowAnswers] = useState(true);
  const [query, setQuery] = useState("");
  const [current, setCurrent] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const subject = SUBJECTS.find((item) => item.questionType === active) ?? SUBJECTS[0];
  const loaded = cache[active];

  // Открыли на другом разделе — переключаемся
  const [lastInitial, setLastInitial] = useState(initialType);
  if (initialType !== lastInitial) {
    setLastInitial(initialType);
    if (initialType) setActive(initialType);
  }

  const load = useCallback(async (questionType: string, title: string) => {
    setCache((prev) => ({ ...prev, [questionType]: { status: "loading" } }));
    try {
      const response = await fetch(`/api/questions?type=${encodeURIComponent(title)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.details || data.error || "Суроолор жүктөлгөн жок");
      setCache((prev) => ({ ...prev, [questionType]: { status: "ready", questions: data as BankQuestion[] } }));
    } catch (error) {
      setCache((prev) => ({
        ...prev,
        [questionType]: { status: "error", message: error instanceof Error ? error.message : "Белгисиз ката" },
      }));
    }
  }, []);

  useEffect(() => {
    if (!open || cache[active]) return;
    const title = SUBJECTS.find((item) => item.questionType === active)?.title;
    if (!title) return;
    // Загрузка раздела при первом открытии вкладки
    void load(active, title);
  }, [active, cache, load, open]);

  // Esc закрывает, страница под окном не прокручивается
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, open]);

  const questions = useMemo(() => (loaded?.status === "ready" ? loaded.questions : []), [loaded]);
  const isReading = active === "READING_COMPREHENSION";

  const sections = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const all = buildSections(questions, isReading);
    if (!needle) return all;
    return all
      .map((section) => {
        const passageHit = section.passage?.text.toLowerCase().includes(needle) ?? false;
        const items = passageHit
          ? section.items
          : section.items.filter(({ question, number }) => {
              if (String(number) === needle) return true;
              const haystack = [question.questionText ?? "", ...question.options.map((o) => o.textValue ?? "")]
                .join(" ")
                .toLowerCase();
              return haystack.includes(needle);
            });
        return { ...section, items };
      })
      .filter((section) => section.items.length > 0);
  }, [isReading, query, questions]);

  const totalPoints = useMemo(() => questions.reduce((sum, q) => sum + q.points, 0), [questions]);

  const jumpTo = (id: number) => {
    setCurrent(id);
    const target = listRef.current?.querySelector(`[data-question="${id}"]`);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const switchTab = (questionType: string) => {
    setActive(questionType);
    setQuery("");
    setCurrent(null);
    listRef.current?.scrollTo({ top: 0 });
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/70 p-0 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Суроолор банкы"
        className={`flex h-full w-full max-w-6xl flex-col overflow-hidden sm:rounded-3xl ${PANEL}`}
        onClick={(event) => event.stopPropagation()}
      >
        {/* Шапка */}
        <header className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-white/[0.08] px-4 py-4 sm:px-6">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-600 text-black shadow-lg shadow-orange-950/40">
            <BookIcon />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-semibold tracking-tight">Суроолор банкы</h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-white/55">
              <Chip>{subject.title}</Chip>
              <Chip>{subject.durationMin} мүнөт</Chip>
              {loaded?.status === "ready" && (
                <>
                  <Chip>{questions.length} суроо</Chip>
                  <Chip>{totalPoints} балл</Chip>
                </>
              )}
            </div>
          </div>
          <Switch checked={showAnswers} onChange={setShowAnswers} label="Туура жооптор" />
          <IconButton onClick={onClose} title="Жабуу (Esc)" aria-label="Жабуу">
            <CloseIcon />
          </IconButton>
        </header>

        {/* Вкладки разделов */}
        <nav className="border-b border-white/[0.08] px-3 py-2.5 sm:px-5">
          <div className="flex gap-1 overflow-x-auto rounded-2xl bg-black/25 p-1">
            {SUBJECTS.map((item, index) => {
              const state = cache[item.questionType];
              const count = state?.status === "ready" ? state.questions.length : null;
              const selected = item.questionType === active;
              return (
                <button
                  key={item.questionType}
                  onClick={() => switchTab(item.questionType)}
                  className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm transition ${
                    selected
                      ? "bg-gradient-to-r from-amber-400 to-orange-500 font-semibold text-black shadow"
                      : "text-white/65 hover:bg-white/[0.07] hover:text-white"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-bold ${
                      selected ? "bg-black/15" : "bg-white/10"
                    }`}
                  >
                    {index + 1}
                  </span>
                  {SHORT_TITLES[item.questionType] ?? item.title}
                  {count !== null && (
                    <span
                      className={`rounded-full px-1.5 text-[11px] tabular-nums ${selected ? "bg-black/15" : "bg-white/10 text-white/60"}`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="flex min-h-0 flex-1">
          {/* Навигация по номерам */}
          <aside className="hidden w-60 shrink-0 flex-col border-r border-white/[0.08] bg-black/15 md:flex">
            <div className="p-3">
              <SearchBox value={query} onChange={setQuery} placeholder="Издөө же №" />
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto px-3 pb-4">
              {sections.map((section, i) => (
                <div key={section.passage?.id ?? `s${i}`}>
                  {section.passage && (
                    <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/35">
                      Текст {section.passage.index}
                    </div>
                  )}
                  <div className="grid grid-cols-5 gap-1.5">
                    {section.items.map(({ question, number }) => (
                      <button
                        key={question.id}
                        onClick={() => jumpTo(question.id)}
                        className={`h-8 rounded-lg text-xs font-semibold tabular-nums transition ${
                          current === question.id
                            ? "bg-amber-400 text-black shadow"
                            : "bg-white/[0.05] text-white/70 hover:bg-white/[0.12] hover:text-white"
                        }`}
                      >
                        {number}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </aside>

          {/* Список вопросов */}
          <div ref={listRef} className="min-w-0 flex-1 overflow-y-auto">
            <div className="mx-auto max-w-3xl space-y-4 px-3 py-5 sm:px-6 sm:py-6">
              {/* Поиск на мобильном */}
              <div className="md:hidden">
                <SearchBox value={query} onChange={setQuery} placeholder="Издөө же суроонун номери" />
              </div>

              {active === "MAT1" && <Mat1Legend />}

              {!loaded || loaded.status === "loading" ? (
                <Skeleton />
              ) : loaded.status === "error" ? (
                <div className="rounded-2xl border border-rose-400/25 bg-rose-500/10 p-6 text-center text-sm text-rose-100">
                  <p className="font-semibold">Суроолор жүктөлгөн жок</p>
                  <p className="mt-1 text-rose-100/70">{loaded.message}</p>
                  <button
                    onClick={() => void load(subject.questionType, subject.title)}
                    className="mt-4 rounded-xl bg-rose-500/90 px-4 py-2 font-semibold text-white transition hover:bg-rose-500"
                  >
                    Кайра аракет кылуу
                  </button>
                </div>
              ) : sections.length === 0 ? (
                <div className="py-16 text-center text-sm text-white/45">
                  {questions.length === 0 ? "Бул бөлүмдө суроолор жок" : "Эч нерсе табылган жок"}
                </div>
              ) : (
                sections.map((section, i) => (
                  <section key={section.passage?.id ?? `s${i}`} className="space-y-4">
                    {section.passage && <Passage index={section.passage.index} text={section.passage.text} />}
                    {section.items.map(({ question, number }) => (
                      <QuestionCard
                        key={question.id}
                        question={question}
                        number={number}
                        kind={active}
                        showAnswers={showAnswers}
                      />
                    ))}
                  </section>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Части
// ------------------------------------------------------------

function Chip({ children }: { children: ReactNode }) {
  return <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5">{children}</span>;
}

function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative">
      <svg
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
      </svg>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-white/10 bg-black/30 py-2 pl-9 pr-3 text-sm text-white placeholder:text-white/30 transition focus:border-amber-400/70 focus:outline-none focus:ring-2 focus:ring-amber-400/20"
      />
    </div>
  );
}

/** Сканы и рисунки из базы — на светлой подложке, чтобы их было видно */
function Picture({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} loading="lazy" className={`rounded-lg bg-white p-1.5 ${className}`} />
  );
}

function Mat1Legend() {
  return (
    <div className={`${CARD} p-4 text-sm`}>
      <p className="font-semibold text-white/90">А жана Б тилкелериндеги чоңдуктарды салыштыргыла</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {MAT1_KEY.map((text, i) => (
          <div key={text} className="flex items-center gap-2.5 text-white/65">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/[0.08] text-xs font-bold text-white">
              {OPTION_LABELS[i]}
            </span>
            {text}
          </div>
        ))}
      </div>
    </div>
  );
}

function Passage({ index, text }: { index: number; text: string }) {
  const [expanded, setExpanded] = useState(false);
  const lines = text.split("\n");
  return (
    <article className="rounded-2xl border border-amber-300/15 bg-gradient-to-b from-amber-200/[0.06] to-transparent p-5 sm:p-6">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-amber-300/80">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          Текст {index}
        </h3>
        <button
          onClick={() => setExpanded((v) => !v)}
          className="rounded-lg px-2 py-1 text-xs font-medium text-amber-300 transition hover:bg-amber-400/10"
        >
          {expanded ? "Кыскартуу" : "Толук окуу"}
        </button>
      </div>
      <div
        className={`relative space-y-2 font-serif text-[15.5px] leading-[1.75] text-white/80 ${
          expanded ? "" : "max-h-56 overflow-hidden"
        }`}
      >
        {lines.map((line, i) =>
          /^_{4,}$/.test(line.trim()) ? (
            <hr key={i} className="my-3 border-white/10" />
          ) : (
            <p key={i}>
              <RichText text={line} singleStar="bold" />
            </p>
          )
        )}
        {!expanded && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#15110e] to-transparent" />
        )}
      </div>
    </article>
  );
}

function QuestionCard({
  question,
  number,
  kind,
  showAnswers,
}: {
  question: BankQuestion;
  number: number;
  kind: string;
  showAnswers: boolean;
}) {
  const options = sortOptions(question.options);
  const isMat1 = kind === "MAT1";
  const boldPrompt = kind === "ANALOGY" || kind === "GRAMMAR";

  return (
    <article data-question={question.id} className={`scroll-mt-4 p-4 sm:p-6 ${CARD}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-xs font-medium text-white/45">
          <span className="flex h-8 min-w-8 items-center justify-center rounded-lg bg-amber-400/15 px-2 text-sm font-bold text-amber-300 tabular-nums">
            {number}
          </span>
          суроо
        </span>
        <span className="rounded-full border border-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/55">
          {question.points} балл
        </span>
      </div>

      {question.imageUrl && (
        <Picture
          src={question.imageUrl}
          alt={`${number}-суроонун сүрөтү`}
          className="mx-auto mb-4 block max-h-[420px] w-auto max-w-full"
        />
      )}

      {question.questionText && (
        <div
          className={`mb-5 whitespace-pre-line text-[17px] leading-relaxed text-white/90 ${boldPrompt ? "font-semibold" : ""} ${
            isMat1 ? "text-center" : ""
          }`}
        >
          <RichText text={question.questionText} />
        </div>
      )}

      {isMat1 ? (
        <Mat1Columns options={options} />
      ) : (
        <ol className="space-y-2">
          {options.map((option, index) => {
            const label = OPTION_LABELS[index] ?? String(index + 1);
            const correct = showAnswers && option.isCorrect;
            return (
              <li
                key={option.id}
                className={`flex items-start gap-3 rounded-xl border px-3 py-2.5 transition ${
                  correct ? "border-emerald-400/50 bg-emerald-400/[0.08]" : "border-white/[0.08] bg-black/10"
                }`}
              >
                {!hasOwnLabel(option.textValue) && (
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${
                      correct ? "bg-emerald-400 text-black" : "bg-white/[0.07] text-white/70"
                    }`}
                  >
                    {label}
                  </span>
                )}
                <div className="min-w-0 flex-1 pt-0.5 text-[16px] leading-relaxed text-white/85">
                  {option.textValue && <RichText text={option.textValue} />}
                  {option.imageUrl && <Picture src={option.imageUrl} alt={`${label} варианты`} className="max-h-48 max-w-full" />}
                </div>
                {correct && <CheckIcon />}
              </li>
            );
          })}
        </ol>
      )}

      {showAnswers && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.08] pt-3 text-sm">
          <span className="text-white/45">Туура жооп:</span>
          <span className="rounded-md bg-emerald-400 px-2 py-0.5 font-bold text-black">{correctLabels(question)}</span>
          {isMat1 && <span className="text-white/50">{MAT1_KEY[options.findIndex((o) => o.isCorrect)] ?? ""}</span>}
        </div>
      )}
    </article>
  );
}

/** Математика 1: значения в колонках А и Б (первые два варианта в базе) */
function Mat1Columns({ options }: { options: BankOption[] }) {
  const columns = options.slice(0, 2);
  return (
    <div className="grid grid-cols-2 gap-3">
      {columns.map((option, index) => (
        <div key={option.id} className="overflow-hidden rounded-xl border border-white/15 bg-black/15">
          <div className="border-b border-white/10 bg-white/[0.04] py-1.5 text-center text-[11px] font-bold tracking-[0.14em] text-white/55">
            {index === 0 ? "А ТИЛКЕСИ" : "Б ТИЛКЕСИ"}
          </div>
          <div className="flex min-h-[88px] items-center justify-center p-3 text-center text-[17px] text-white/90">
            {option.textValue && <RichText text={option.textValue} />}
            {option.imageUrl && (
              <Picture src={option.imageUrl} alt={index === 0 ? "А тилкеси" : "Б тилкеси"} className="max-h-40 max-w-full" />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-4">
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className={`animate-pulse p-6 ${CARD}`}>
          <div className="mb-4 h-7 w-10 rounded-lg bg-white/10" />
          <div className="mb-2 h-4 w-3/4 rounded bg-white/10" />
          <div className="mb-5 h-4 w-1/2 rounded bg-white/10" />
          <div className="space-y-2">
            {Array.from({ length: 4 }, (_, j) => (
              <div key={j} className="h-11 rounded-xl bg-white/[0.05]" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function BookIcon() {
  return (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg className="mt-1 h-5 w-5 shrink-0 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
    </svg>
  );
}
