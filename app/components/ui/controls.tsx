"use client";

import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

// ------------------------------------------------------------
// Общие элементы интерфейса в стиле класса: темное стекло, янтарный акцент
// ------------------------------------------------------------

/** Темная стеклянная панель (как пульт экзамена и табло) */
export const PANEL = "border border-white/10 bg-[#14100d]/95 text-white shadow-2xl backdrop-blur-xl";

/** Карточка внутри панели */
export const CARD = "rounded-2xl border border-white/[0.08] bg-white/[0.035]";

/** Текстовое поле */
export const INPUT =
  "w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-sm text-white placeholder:text-white/30 transition focus:border-amber-400/70 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-amber-400/20";

/** Переключатель вкл/выкл вместо стандартного чекбокса браузера */
export function Switch({
  checked,
  onChange,
  label,
  className = "",
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`group flex select-none items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] py-1.5 pl-1.5 pr-3 text-xs font-medium text-white/80 transition hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50 ${className}`}
    >
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 ${
          checked ? "bg-gradient-to-r from-amber-400 to-orange-500" : "bg-white/15"
        }`}
      >
        <span
          className={`absolute h-4 w-4 rounded-full bg-white shadow-md transition-transform duration-200 ${
            checked ? "translate-x-[18px]" : "translate-x-0.5"
          }`}
        />
      </span>
      {label}
    </button>
  );
}

/** Выбор одного варианта из карточек (режим работы и т.п.) */
export function ChoiceCard({
  selected,
  title,
  hint,
  onSelect,
}: {
  selected: boolean;
  title: string;
  hint?: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50 ${
        selected ? "border-amber-400/70 bg-amber-400/10" : "border-white/10 bg-white/[0.03] hover:border-white/25"
      }`}
    >
      <span
        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 transition ${
          selected ? "border-amber-400" : "border-white/30"
        }`}
      >
        {selected && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
      </span>
      <span>
        <span className="block text-sm font-semibold text-white">{title}</span>
        {hint && <span className="mt-0.5 block text-xs text-white/50">{hint}</span>}
      </span>
    </button>
  );
}

/** Поле с подписью */
export function Field({
  label,
  ...props
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-white/45">{label}</span>
      <input {...props} className={INPUT} />
    </label>
  );
}

type ButtonKind = "primary" | "ghost" | "danger";

const BUTTON: Record<ButtonKind, string> = {
  primary:
    "bg-gradient-to-r from-amber-400 to-orange-500 text-black shadow-lg shadow-orange-950/40 hover:brightness-110",
  ghost: "border border-white/10 bg-white/[0.04] text-white/85 hover:bg-white/10 hover:text-white",
  danger: "bg-rose-500/90 text-white hover:bg-rose-500",
};

export function Button({
  kind = "ghost",
  className = "",
  ...props
}: { kind?: ButtonKind } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50 disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON[kind]} ${className}`}
    />
  );
}

/** Круглая кнопка-иконка (закрыть и т.п.) */
export function IconButton({ className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white/60 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50 ${className}`}
    />
  );
}

export function CloseIcon() {
  return (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  );
}
