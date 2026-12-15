"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { brandFor } from "../components/classroom/brand";
import { STATUS_STYLE, STATUS_TEXT } from "./format";

/** Фон и прокрутка страниц истории (у body прокрутка выключена ради 3D-класса) */
export function PageShell({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 overflow-y-auto bg-[radial-gradient(ellipse_at_top,#2a1d12_0%,#120d0a_45%,#0b0806_100%)] text-white">
      <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">{children}</div>
    </div>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm text-white/55 transition hover:bg-white/5 hover:text-white"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
      </svg>
      {children}
    </Link>
  );
}

export function StatusPill({ status }: { status: string | null }) {
  if (!status) return null;
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[status] ?? STATUS_STYLE.PENDING}`}>
      {STATUS_TEXT[status] ?? status}
    </span>
  );
}

export function SeatDot({ provider, className = "h-2.5 w-2.5" }: { provider: string; className?: string }) {
  const accent = brandFor(provider).accent;
  return (
    <span
      className={`inline-block shrink-0 rounded-full ${className}`}
      style={{ background: accent, boxShadow: `0 0 10px ${accent}66` }}
    />
  );
}

/** Крупная цифра с подписью */
export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-medium uppercase tracking-wider text-white/40">{label}</div>
      <div className="mt-1 truncate font-mono text-xl font-semibold tabular-nums text-white sm:text-2xl">{value}</div>
      {hint && <div className="mt-0.5 truncate text-xs text-white/45">{hint}</div>}
    </div>
  );
}
