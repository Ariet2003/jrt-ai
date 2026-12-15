"use client";

import { Fragment } from "react";
import { BlockMath, InlineMath } from "react-katex";

type StarMode = "italic" | "bold";

/**
 * Текст с формулами LaTeX ($...$, $$...$$, \( \), \[ \]), **жирным** / *курсивом*
 * и пропусками «____». Формулы без $ (как в части вопросов в базе) находятся
 * автоматически. Используется для условий вопросов и рассуждений моделей.
 */
export default function RichText({
  text,
  className,
  singleStar = "italic",
}: {
  text: string;
  className?: string;
  /** Что означает *текст*: курсив (по умолчанию) или жирный (тексты для чтения) */
  singleStar?: StarMode;
}) {
  const normalized = autoDelimit(
    text.replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => `$$${m}$$`).replace(/\\\(([\s\S]+?)\\\)/g, (_, m) => `$${m}$`)
  );

  const parts = normalized.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);

  return (
    <span className={className}>
      {parts.map((part, index) => {
        if (!part) return null;
        if (part.startsWith("$$") && part.endsWith("$$") && part.length > 4) {
          return <SafeMath key={index} math={part.slice(2, -2)} block />;
        }
        if (part.startsWith("$") && part.endsWith("$") && part.length > 2) {
          return <SafeMath key={index} math={part.slice(1, -1)} />;
        }
        return <Fragment key={index}>{renderEmphasis(part, singleStar)}</Fragment>;
      })}
    </span>
  );
}

function SafeMath({ math, block = false }: { math: string; block?: boolean }) {
  const content = math.includes("\\frac") && !math.includes("\\displaystyle") && !block ? `\\displaystyle ${math}` : math;
  return block ? (
    <BlockMath math={content} renderError={() => <code>{math}</code>} />
  ) : (
    <InlineMath math={content} renderError={() => <code>{math}</code>} />
  );
}

function renderEmphasis(text: string, singleStar: StarMode) {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|_{4,})/g);
  return tokens.map((token, index) => {
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return <strong key={index}>{token.slice(2, -2)}</strong>;
    }
    if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      const inner = token.slice(1, -1);
      return singleStar === "bold" ? <strong key={index}>{inner}</strong> : <em key={index}>{inner}</em>;
    }
    if (/^_{4,}$/.test(token)) {
      // Пропуск показываем подчеркиваниями, как в бланке ЖРТ, а не сплошной чертой
      return (
        <span key={index} aria-label="пропуск" className="mx-0.5 whitespace-nowrap font-mono tracking-[0.12em] opacity-70">
          {"_".repeat(Math.min(Math.max(token.length, 5), 8))}
        </span>
      );
    }
    return <Fragment key={index}>{token}</Fragment>;
  });
}

// ------------------------------------------------------------
// Формулы без $: \frac{1}{2}, a_{18}, x^2, \left( … \right), a19 → a_{19}
// ------------------------------------------------------------

const HAS_DELIMITERS = /\$\$[\s\S]+?\$\$|\$[^$]+?\$/;
const HAS_LATEX = /\\[a-zA-Z]+|[a-zA-Z][_^]\{/;

function matchingBrace(str: string, open: number): number {
  let depth = 1;
  let pos = open + 1;
  while (pos < str.length && depth > 0) {
    if (str[pos] === "{" && str[pos - 1] !== "\\") depth += 1;
    else if (str[pos] === "}" && str[pos - 1] !== "\\") depth -= 1;
    pos += 1;
  }
  return depth === 0 ? pos - 1 : -1;
}

function matchingRight(str: string, from: number): number {
  let depth = 1;
  let pos = from;
  while (pos < str.length) {
    if (str.startsWith("\\left", pos)) {
      depth += 1;
      pos += 5;
    } else if (str.startsWith("\\right", pos)) {
      depth -= 1;
      pos += 6;
      if (depth === 0) return Math.min(str.length, pos + 1);
    } else {
      pos += 1;
    }
  }
  return -1;
}

/** Хвост из индексов/степеней после формулы: ^{2}, _n */
function scripts(text: string, from: number): number {
  let end = from;
  while (end < text.length && (text[end] === "^" || text[end] === "_")) {
    end += 1;
    if (text[end] === "{") {
      const close = matchingBrace(text, end);
      if (close === -1) break;
      end = close + 1;
    } else if (end < text.length && /[a-zA-Z0-9]/.test(text[end])) {
      end += 1;
    } else {
      break;
    }
  }
  return end;
}

/** Оборачивает найденные формулы в $…$, если в тексте нет явных разделителей */
export function autoDelimit(text: string): string {
  if (!text || HAS_DELIMITERS.test(text) || !HAS_LATEX.test(text)) return text;

  let out = "";
  let i = 0;
  while (i < text.length) {
    // \left … \right
    if (text.startsWith("\\left", i)) {
      const right = matchingRight(text, i + 5);
      if (right !== -1) {
        const end = scripts(text, right);
        out += `$${text.slice(i, end)}$`;
        i = end;
        continue;
      }
    }
    // Команда: \frac{..}{..}, \sqrt{..}, \pi …
    if (text[i] === "\\" && /[a-zA-Z]/.test(text[i + 1] ?? "")) {
      let end = i + 1;
      while (end < text.length && /[a-zA-Z]/.test(text[end])) end += 1;
      while (text[end] === "{") {
        const close = matchingBrace(text, end);
        if (close === -1) break;
        end = close + 1;
      }
      end = scripts(text, end);
      out += `$${text.slice(i, end)}$`;
      i = end;
      continue;
    }
    // Латинская буква с индексом или степенью
    const prevIsLetter = i > 0 && /\p{L}/u.test(text[i - 1]);
    if (!prevIsLetter && /[a-zA-Z]/.test(text[i]) && i + 1 < text.length) {
      if (text[i + 1] === "_" || text[i + 1] === "^") {
        const end = scripts(text, i + 1);
        if (end > i + 2) {
          out += `$${text.slice(i, end)}$`;
          i = end;
          continue;
        }
      } else if (/[0-9]/.test(text[i + 1])) {
        let end = i + 1;
        while (end < text.length && /[0-9]/.test(text[end])) end += 1;
        if (!/\p{L}/u.test(text[end] ?? "")) {
          out += `$${text[i]}_{${text.slice(i + 1, end)}}$`;
          i = end;
          continue;
        }
      }
    }
    out += text[i];
    i += 1;
  }
  return out;
}
