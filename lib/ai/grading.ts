import { OPTION_LABELS } from '@/lib/test-config';

export interface PromptOption {
  id: number;
  textValue: string | null;
  imageUrl: string | null;
}

export interface PromptQuestion {
  questionNumber: number;
  questionText: string | null;
  imageUrl: string | null;
  readingText: string | null;
  options: PromptOption[];
}

/** Формат ответа: короткое рассуждение и итоговая строка «ЖООП: N» */
export const ANSWER_FORMAT = [
  'Адегенде кыскача ой жүгүрт: чечимиңдин негизги кадамдарын 2–6 кыска сүйлөм менен жаз.',
  'Эң акыркы сапка жоопту так ушул форматта жаз: «ЖООП: N», мында N — варианттын номери (1, 2, 3, 4 же 5).',
  'ЖООП сабынан кийин эч нерсе жазба.',
].join(' ');

/** Короткая подсказка без правил разделов (на случай, если раздел неизвестен) */
export const SYSTEM_PROMPT = [
  'Сен Кыргызстандын Жалпы республикалык тестирлөөсүн (ЖРТ/ОРТ) тапшырып жаткан студентсиң.',
  'Ар бир суроонун бир гана туура варианты бар.',
  ANSWER_FORMAT,
].join(' ');

/** Приводит относительный путь картинки к абсолютному URL */
export function toAbsoluteUrl(
  url: string | null | undefined,
  origin: string
): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('data:')) return null;
  try {
    return new URL(trimmed, origin).toString();
  } catch {
    return null;
  }
}

/** Собирает текст запроса к ИИ по одному вопросу */
export function buildPrompt(
  subjectTitle: string,
  question: PromptQuestion
): string {
  const lines: string[] = [`Предмет: ${subjectTitle}`];

  if (question.readingText) {
    lines.push('', 'Текст:', question.readingText.replace(/_{4,}/g, '____'));
  }

  lines.push('', `Суроо №${question.questionNumber}:`);

  if (question.questionText) {
    lines.push(question.questionText);
  }

  if (question.imageUrl) {
    lines.push('(Суроонун шарты сүрөттө берилген.)');
  }

  lines.push('', 'Варианттар:');

  question.options.forEach((option, index) => {
    const label = OPTION_LABELS[index] ?? String(index + 1);
    const value = option.textValue?.trim()
      ? option.textValue.trim()
      : option.imageUrl
        ? '(сүрөт менен берилген вариант)'
        : '(бош вариант)';
    lines.push(`${index + 1}) [${label}] ${value}`);
  });

  lines.push(
    '',
    `Кыскача чечимиңди жаз, анан акыркы сапка «ЖООП: N» деп жаз (N — 1 менен ${question.options.length} ортосундагы сан).`
  );

  return lines.join('\n');
}

const CYRILLIC_LABEL_INDEX: Record<string, number> = {
  А: 0,
  Б: 1,
  В: 2,
  Г: 3,
  Д: 4,
};

const LATIN_LABEL_INDEX: Record<string, number> = {
  A: 0,
  B: 1,
  C: 2,
  D: 3,
  E: 4,
};

const TOKEN_PATTERN = '([1-9]|[АБВГД]|[A-E])';

/** Ключевое слово итогового ответа: «ЖООП: 3», «**Ответ:** Б», «Answer - C» */
const EXPLICIT_ANSWER = new RegExp(
  `(?<![\\p{L}])(?:ЖООП|ЖОП|ОТВЕТ|ANSWER|JOOP)[\\s*_:\\-–—=]+[(\\[«"]?\\s*${TOKEN_PATTERN}(?![\\p{L}\\p{N}])`,
  'giu'
);

/** Строка, которая целиком состоит из метки варианта: «3», «(Б)», «[2].» */
const BARE_TOKEN_LINE = new RegExp(
  `^[*_\\s]*[(\\[«"]?\\s*${TOKEN_PATTERN}\\s*[)\\]»"]?[.!]?[*_\\s]*$`,
  'iu'
);

function tokenToIndex(token: string): number | null {
  const upper = token.toUpperCase();
  if (/^[1-9]$/.test(upper)) return Number(upper) - 1;
  return CYRILLIC_LABEL_INDEX[upper] ?? LATIN_LABEL_INDEX[upper] ?? null;
}

export interface ParsedReply {
  /** Индекс выбранного варианта (0-based) или null, если распознать не удалось */
  selectedIndex: number | null;
  /** Рассуждение модели без строки с итоговым ответом */
  reasoning: string | null;
}

const MAX_REASONING_LENGTH = 6000;

function cleanReasoning(text: string): string | null {
  const cleaned = text
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_REASONING_LENGTH);
  return cleaned || null;
}

/**
 * Разбирает ответ модели: рассуждение + итоговая строка «ЖООП: N».
 *
 * Порядок поиска, от самого надежного к менее надежному:
 * 1. Последнее явное «ЖООП/Ответ/Answer: N» (модель могла упомянуть варианты в рассуждении).
 * 2. Последняя непустая строка, состоящая только из метки варианта.
 * 3. Очень короткий ответ без рассуждения (старый формат «3») — первая подходящая цифра/буква.
 * Цифры внутри длинного рассуждения намеренно не используются: это были бы числа из решения.
 */
export function parseReply(raw: string, optionCount: number): ParsedReply {
  // Некоторые модели присылают скрытое рассуждение в тегах <think>
  const text = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  if (!text) return { selectedIndex: null, reasoning: null };

  const inRange = (index: number | null): number | null =>
    index !== null && index >= 0 && index < optionCount ? index : null;

  // 1. Явный итоговый ответ — берем последний
  const explicit = [...text.matchAll(EXPLICIT_ANSWER)];
  for (let i = explicit.length - 1; i >= 0; i -= 1) {
    const match = explicit[i];
    const index = inRange(tokenToIndex(match[1]));
    if (index !== null) {
      const lineStart = text.lastIndexOf('\n', match.index ?? 0) + 1;
      return {
        selectedIndex: index,
        reasoning: cleanReasoning(text.slice(0, lineStart)),
      };
    }
  }

  // 2. Последняя строка — только метка варианта
  const lines = text.split('\n');
  let last = lines.length - 1;
  while (last >= 0 && !lines[last].trim()) last -= 1;
  if (last >= 0) {
    const bare = lines[last].match(BARE_TOKEN_LINE);
    if (bare) {
      const index = inRange(tokenToIndex(bare[1]));
      if (index !== null) {
        return {
          selectedIndex: index,
          reasoning: cleanReasoning(lines.slice(0, last).join('\n')),
        };
      }
    }
  }

  // 3. Короткий ответ без рассуждения
  if (text.length <= 24) {
    const digit = text.match(/[1-9]/g)?.map((d) => inRange(Number(d) - 1)).find((i) => i !== null);
    if (digit !== undefined && digit !== null) {
      return { selectedIndex: digit, reasoning: null };
    }
    const letter = text
      .toUpperCase()
      .match(/(?:^|[\s(\[])([АБВГД]|[A-E])(?=$|[\s).\],:])/);
    if (letter) {
      return { selectedIndex: inRange(tokenToIndex(letter[1])), reasoning: null };
    }
  }

  return { selectedIndex: null, reasoning: cleanReasoning(text) };
}

/** Совместимость: только индекс выбранного варианта */
export function parseSelectedIndex(
  raw: string,
  optionCount: number
): number | null {
  return parseReply(raw, optionCount).selectedIndex;
}

export function labelForIndex(index: number): string {
  return OPTION_LABELS[index] ?? String(index + 1);
}
