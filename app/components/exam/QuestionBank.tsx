"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { OPTION_LABELS, SUBJECTS } from "@/lib/test-config";
import RichText from "./RichText";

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
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/70 p-0 backdrop-blur-sm sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Суроолор банкы"
        className="flex h-full w-full max-w-6xl flex-col overflow-hidden border border-white/10 bg-[#100d0b]/95 text-white shadow-2xl sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Шапка */}
        <header className="flex flex-wrap items-center gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 text-black">
            <BookIcon />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-semibold">Суроолор банкы</h2>
            <p className="truncate text-xs text-white/50">
              {subject.title} · {subject.durationMin} мүнөт
              {loaded?.status === "ready" && ` · ${questions.length} суроо · ${totalPoints} балл`}
            </p>
          </div>
          <label className="flex cursor-pointer select-none items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/80">
            <input
              type="checkbox"
              className="h-4 w-4 accent-emerald-400"
              checked={showAnswers}
              onChange={(event) => setShowAnswers(event.target.checked)}
            />
            Туура жоопторду көрсөтүү
          </label>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-white/70 transition hover:bg-white/10 hover:text-white"
            title="Жабуу (Esc)"
            aria-label="Жабуу"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </header>

        {/* Вкладки разделов */}
        <nav className="flex gap-1.5 overflow-x-auto border-b border-white/10 px-3 py-2 sm:px-5">
          {SUBJECTS.map((item, index) => {
            const state = cache[item.questionType];
            const count = state?.status === "ready" ? state.questions.length : null;
            const selected = item.questionType === active;
            return (
              <button
                key={item.questionType}
                onClick={() => switchTab(item.questionType)}
                className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm transition ${
                  selected ? "bg-amber-400 font-semibold text-black" : "text-white/70 hover:bg-white/10 hover:text-white"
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
                  <span className={`rounded-full px-1.5 text-[11px] ${selected ? "bg-black/15" : "bg-white/10"}`}>{count}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex min-h-0 flex-1">
          {/* Навигация по номерам */}
          <aside className="hidden w-56 shrink-0 flex-col border-r border-white/10 md:flex">
            <div className="p-3">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Издөө же №"
                className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/35 focus:border-amber-400/60 focus:outline-none"
              />
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto px-3 pb-4">
              {sections.map((section, i) => (
                <div key={section.passage?.id ?? `s${i}`}>
                  {section.passage && (
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-white/40">
                      Текст {section.passage.index}
                    </div>
                  )}
                  <div className="grid grid-cols-5 gap-1.5">
                    {section.items.map(({ question, number }) => (
                      <button
                        key={question.id}
                        onClick={() => jumpTo(question.id)}
                        className={`h-8 rounded-md text-xs font-semibold transition ${
                          current === question.id
                            ? "bg-amber-400 text-black"
                            : "bg-white/5 text-white/75 hover:bg-white/15"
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
          <div ref={listRef} className="min-w-0 flex-1 overflow-y-auto bg-[#f6f3ee] text-[#1b1712]">
            <div className="mx-auto max-w-3xl space-y-5 px-3 py-5 sm:px-6">
              {/* Поиск на мобильном */}
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Издөө же суроонун номери"
                className="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm md:hidden"
              />

              {active === "MAT1" && <Mat1Legend />}

              {!loaded || loaded.status === "loading" ? (
                <Skeleton />
              ) : loaded.status === "error" ? (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
                  <p className="font-semibold">Суроолор жүктөлгөн жок</p>
                  <p className="mt-1 text-red-600/80">{loaded.message}</p>
                  <button
                    onClick={() => void load(subject.questionType, subject.title)}
                    className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-white hover:bg-red-700"
                  >
                    Кайра аракет кылуу
                  </button>
                </div>
              ) : sections.length === 0 ? (
                <div className="py-16 text-center text-sm text-black/50">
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

function Mat1Legend() {
  return (
    <div className="rounded-2xl border border-black/10 bg-white p-4 text-sm shadow-sm">
      <p className="font-semibold">А жана Б тилкелериндеги чоңдуктарды салыштыргыла</p>
      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {MAT1_KEY.map((text, i) => (
          <div key={text} className="flex items-center gap-2 text-black/70">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-black/5 text-xs font-bold text-black">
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
    <article className="rounded-2xl border border-amber-900/15 bg-[#fffaf0] p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-bold uppercase tracking-wide text-amber-900/70">Текст {index}</h3>
        <button onClick={() => setExpanded((v) => !v)} className="text-xs font-medium text-amber-800 hover:underline">
          {expanded ? "Кыскартуу" : "Толук окуу"}
        </button>
      </div>
      <div
        className={`relative space-y-1.5 font-serif text-[15px] leading-relaxed text-black/85 ${
          expanded ? "" : "max-h-56 overflow-hidden"
        }`}
      >
        {lines.map((line, i) =>
          /^_{4,}$/.test(line.trim()) ? (
            <hr key={i} className="my-2 border-black/20" />
          ) : (
            <p key={i}>
              <RichText text={line} singleStar="bold" />
            </p>
          )
        )}
        {!expanded && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#fffaf0]" />}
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
    <article data-question={question.id} className="scroll-mt-4 rounded-2xl border border-black/10 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="flex h-8 min-w-8 items-center justify-center rounded-lg bg-[#1b1712] px-2 text-sm font-bold text-white">
          {number}
        </span>
        <span className="rounded-full bg-black/5 px-2.5 py-1 text-xs font-medium text-black/60">
          {question.points} балл
        </span>
      </div>

      {question.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={question.imageUrl}
          alt={`${number}-суроонун сүрөтү`}
          loading="lazy"
          className="mx-auto mb-4 max-h-[420px] w-auto max-w-full rounded-lg"
        />
      )}

      {question.questionText && (
        <div
          className={`mb-4 whitespace-pre-line text-[17px] leading-relaxed ${boldPrompt ? "font-semibold" : ""} ${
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
                  correct ? "border-emerald-500/60 bg-emerald-50" : "border-black/10"
                }`}
              >
                {!hasOwnLabel(option.textValue) && (
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${
                      correct ? "bg-emerald-500 text-white" : "bg-black/5 text-black/70"
                    }`}
                  >
                    {label}
                  </span>
                )}
                <div className="min-w-0 flex-1 pt-0.5 text-[16px] leading-relaxed">
                  {option.textValue && <RichText text={option.textValue} />}
                  {option.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={option.imageUrl} alt={`${label} варианты`} loading="lazy" className="max-h-48 max-w-full" />
                  )}
                </div>
                {correct && <CheckIcon />}
              </li>
            );
          })}
        </ol>
      )}

      {showAnswers && (
        <div className="mt-4 flex items-center gap-2 border-t border-black/10 pt-3 text-sm">
          <span className="text-black/50">Туура жооп:</span>
          <span className="rounded-md bg-emerald-500 px-2 py-0.5 font-bold text-white">{correctLabels(question)}</span>
          {isMat1 && <span className="text-black/50">{MAT1_KEY[options.findIndex((o) => o.isCorrect)] ?? ""}</span>}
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
        <div key={option.id} className="rounded-xl border-2 border-[#1b1712]/80">
          <div className="border-b border-black/10 py-1 text-center text-xs font-bold tracking-wide text-black/60">
            {index === 0 ? "А ТИЛКЕСИ" : "Б ТИЛКЕСИ"}
          </div>
          <div className="flex min-h-[88px] items-center justify-center p-3 text-center text-[17px]">
            {option.textValue && <RichText text={option.textValue} />}
            {option.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={option.imageUrl} alt={index === 0 ? "А тилкеси" : "Б тилкеси"} loading="lazy" className="max-h-40 max-w-full" />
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
        <div key={i} className="animate-pulse rounded-2xl border border-black/5 bg-white p-6">
          <div className="mb-4 h-6 w-10 rounded bg-black/10" />
          <div className="mb-2 h-4 w-3/4 rounded bg-black/10" />
          <div className="mb-5 h-4 w-1/2 rounded bg-black/10" />
          <div className="space-y-2">
            {Array.from({ length: 4 }, (_, j) => (
              <div key={j} className="h-10 rounded-xl bg-black/5" />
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
    <svg className="mt-1 h-5 w-5 shrink-0 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
    </svg>
  );
}
