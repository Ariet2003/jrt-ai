// Форматирование чисел и дат для страниц истории.
// Время показываем по Бишкеку, чтобы сервер и браузер рисовали одинаково.

const TIME_ZONE = 'Asia/Bishkek';

const dateTime = new Intl.DateTimeFormat('ru-RU', {
  timeZone: TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const timeOnly = new Intl.DateTimeFormat('ru-RU', {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}

export function formatTime(iso: string): string {
  return timeOnly.format(new Date(iso));
}

/** Длительность между двумя моментами: «1 саат 12 мүн», «4 мүн 05 сек» */
export function formatDuration(fromIso: string, toIso: string | null): string {
  if (!toIso) return '—';
  const total = Math.max(0, Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h} саат ${m} мүн`;
  if (m > 0) return `${m} мүн ${String(s).padStart(2, '0')} сек`;
  return `${s} сек`;
}

export function formatSeconds(ms: number | null): string {
  if (ms === null) return '—';
  return `${(ms / 1000).toFixed(1)} сек`;
}

/** Доллары: маленькие суммы с нужной точностью ($0.0042), большие — до центов */
export function formatUsd(value: number | null): string {
  if (value === null) return '—';
  if (value === 0) return '$0';
  if (value < 0.01) return `$${value.toFixed(4)}`;
  if (value < 1) return `$${value.toFixed(3)}`;
  return `$${value.toFixed(2)}`;
}

/** Токены: 950, 12.4k, 1.2M */
export function formatTokens(value: number | null): string {
  if (value === null) return '—';
  if (value < 1000) return String(value);
  if (value < 1_000_000) return `${(value / 1000).toFixed(value < 10_000 ? 1 : 0)}k`;
  return `${(value / 1_000_000).toFixed(1)}M`;
}

export function percent(part: number, whole: number): string {
  if (whole <= 0) return '—';
  return `${Math.round((part / whole) * 100)}%`;
}

export const STATUS_TEXT: Record<string, string> = {
  PENDING: 'Күтүүдө',
  RUNNING: 'Жүрүп жатат',
  COMPLETED: 'Бүттү',
  TIMEOUT: 'Убакыт бүттү',
  FAILED: 'Ката',
};

export const STATUS_STYLE: Record<string, string> = {
  PENDING: 'bg-white/10 text-white/70',
  RUNNING: 'bg-sky-400/15 text-sky-300',
  COMPLETED: 'bg-emerald-400/15 text-emerald-300',
  TIMEOUT: 'bg-amber-400/15 text-amber-300',
  FAILED: 'bg-rose-400/15 text-rose-300',
};
