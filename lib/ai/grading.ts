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

export const SYSTEM_PROMPT = [
  'Сен Кыргызстандын Жалпы республикалык тестирлөөсүн (ЖРТ/ОРТ) тапшырып жаткан студентсиң.',
  'Ар бир суроо үчүн бир гана туура вариантты танда.',
  'Жоопту ТЕК ГАНА варианттын номери менен бер: 1, 2, 3, 4 же 5.',
  'Түшүндүрмө, сүйлөм, белги жазбай, жалаң сан менен жооп бер.',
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
    `Жообуңду 1 менен ${question.options.length} ортосундагы бир сан менен жаз.`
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

/**
 * Извлекает индекс выбранного варианта (0-based) из ответа модели.
 * Возвращает null, если распознать не удалось.
 */
export function parseSelectedIndex(
  raw: string,
  optionCount: number
): number | null {
  const text = raw.trim();
  if (!text) return null;

  const inRange = (index: number | null): number | null =>
    index !== null && index >= 0 && index < optionCount ? index : null;

  // 1. Явное указание: "Жооп: 3", "Ответ - Б", "Answer: C"
  const explicit = text
    .toUpperCase()
    .match(/(?:ЖООП|ОТВЕТ|ANSWER)\s*[:\-–—]?\s*\(?\s*([1-9]|[АБВГД]|[A-E])\b/);
  if (explicit) {
    const token = explicit[1];
    if (/[1-9]/.test(token)) return inRange(Number(token) - 1);
    return inRange(
      CYRILLIC_LABEL_INDEX[token] ?? LATIN_LABEL_INDEX[token] ?? null
    );
  }

  // 2. Первая цифра в допустимом диапазоне
  const digits = text.match(/[1-9]/g);
  if (digits) {
    for (const digit of digits) {
      const index = inRange(Number(digit) - 1);
      if (index !== null) return index;
    }
  }

  // 3. Одиночная буква-метка
  const letter = text
    .toUpperCase()
    .match(/(?:^|[\s(\[])([АБВГД]|[A-E])(?=$|[\s).\],:])/);
  if (letter) {
    const token = letter[1];
    return inRange(
      CYRILLIC_LABEL_INDEX[token] ?? LATIN_LABEL_INDEX[token] ?? null
    );
  }

  return null;
}

export function labelForIndex(index: number): string {
  return OPTION_LABELS[index] ?? String(index + 1);
}
