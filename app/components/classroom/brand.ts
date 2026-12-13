/** Фирменные цвета и места участников в 3D-классе */

export type ProviderKey = 'OPENAI' | 'ANTHROPIC' | 'GOOGLE' | 'DEEPSEEK';

export interface ProviderBrand {
  key: ProviderKey;
  /** Имя по умолчанию (если в настройках не задано свое) */
  name: string;
  /** Основной фирменный цвет: глаза, акценты, подсветка */
  accent: string;
  /** Цвет пиджака робота */
  jacket: string;
  /** Цвет рубашки / вставки */
  shirt: string;
  /** Tailwind-классы для интерфейса */
  ui: {
    text: string;
    bg: string;
    border: string;
    ring: string;
    bar: string;
  };
}

export const PROVIDER_BRANDS: Record<ProviderKey, ProviderBrand> = {
  OPENAI: {
    key: 'OPENAI',
    name: 'ChatGPT',
    accent: '#19c39c',
    jacket: '#1d3b5c',
    shirt: '#f2f4f7',
    ui: {
      text: 'text-emerald-300',
      bg: 'bg-emerald-400',
      border: 'border-emerald-400/50',
      ring: 'ring-emerald-400/70',
      bar: 'from-emerald-400 to-teal-300',
    },
  },
  ANTHROPIC: {
    key: 'ANTHROPIC',
    name: 'Claude',
    accent: '#e8875f',
    jacket: '#8c8c8c',
    shirt: '#e9e2d6',
    ui: {
      text: 'text-orange-300',
      bg: 'bg-orange-400',
      border: 'border-orange-400/50',
      ring: 'ring-orange-400/70',
      bar: 'from-orange-400 to-amber-300',
    },
  },
  GOOGLE: {
    key: 'GOOGLE',
    name: 'Gemini',
    accent: '#8c7bff',
    jacket: '#1f6b46',
    shirt: '#eef2ff',
    ui: {
      text: 'text-violet-300',
      bg: 'bg-violet-400',
      border: 'border-violet-400/50',
      ring: 'ring-violet-400/70',
      bar: 'from-sky-400 to-violet-400',
    },
  },
  DEEPSEEK: {
    key: 'DEEPSEEK',
    name: 'DeepSeek',
    accent: '#5b7cff',
    jacket: '#1b2440',
    shirt: '#c9d6f2',
    ui: {
      text: 'text-blue-300',
      bg: 'bg-blue-400',
      border: 'border-blue-400/50',
      ring: 'ring-blue-400/70',
      bar: 'from-blue-500 to-indigo-300',
    },
  },
};

/** Порядок мест слева направо (как на исходной картинке: ChatGPT, Gemini, Claude, DeepSeek) */
export const SEAT_ORDER: ProviderKey[] = ['OPENAI', 'GOOGLE', 'ANTHROPIC', 'DEEPSEEK'];

export interface Seat {
  position: [number, number, number];
  /** Поворот вокруг Y, чтобы парты стояли дугой лицом к преподавателю */
  rotationY: number;
}

/** Парты стоят дугой, центр дуги — место преподавателя */
export function seatFor(provider: string): Seat {
  const index = Math.max(0, SEAT_ORDER.indexOf(provider as ProviderKey));
  const spread = [-3.3, -1.1, 1.1, 3.3];
  const x = spread[index] ?? 0;
  const z = -Math.abs(x) * 0.16;
  return { position: [x, 0, z], rotationY: -x * 0.07 };
}

export function brandFor(provider: string): ProviderBrand {
  return PROVIDER_BRANDS[provider as ProviderKey] ?? PROVIDER_BRANDS.OPENAI;
}
