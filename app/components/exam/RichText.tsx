"use client";

import { Fragment } from "react";
import { BlockMath, InlineMath } from "react-katex";

/**
 * Текст с формулами LaTeX ($...$, $$...$$, \( \), \[ \]) и **жирным** / *курсивом*.
 * Используется для условий вопросов и рассуждений моделей.
 */
export default function RichText({ text, className }: { text: string; className?: string }) {
  const normalized = text
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => `$$${m}$$`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, m) => `$${m}$`);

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
        return <Fragment key={index}>{renderEmphasis(part)}</Fragment>;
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

function renderEmphasis(text: string) {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
  return tokens.map((token, index) => {
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return <strong key={index}>{token.slice(2, -2)}</strong>;
    }
    if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      return <em key={index}>{token.slice(1, -1)}</em>;
    }
    return <Fragment key={index}>{token}</Fragment>;
  });
}
