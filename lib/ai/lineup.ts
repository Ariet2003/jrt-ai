import type { AiProvider } from '@prisma/client';

/**
 * Режим работы участников.
 * - anthropic_only: все четыре места за партами работают через Anthropic API
 *   с одним ключом Claude, на четырёх разных моделях (временный режим,
 *   пока нет ключей других компаний);
 * - per_provider: каждая компания отвечает своей моделью и своим ключом.
 *
 * Хранится в таблице settings под ключом `ai_mode`. Если ключа нет,
 * используется DEFAULT_AI_MODE.
 */
export type AiMode = 'anthropic_only' | 'per_provider';

export const AI_MODE_SETTING = 'ai_mode';
export const DEFAULT_AI_MODE: AiMode = 'anthropic_only';

export function readAiMode(value: string | undefined | null): AiMode {
  if (value === 'anthropic_only' || value === 'per_provider') return value;
  return DEFAULT_AI_MODE;
}

export interface LineupSeat {
  /** Имя на экране */
  name: string;
  /** Идентификатор модели Anthropic */
  model: string;
  /** Уровень effort (output_config.effort); не задан — значение модели по умолчанию */
  effort?: 'low' | 'medium' | 'high';
}

/**
 * Состав для режима anthropic_only: средние по цене модели Claude, без
 * дорогих Opus и Fable. Идентификаторы и цены сверены с официальной
 * документацией Anthropic (Models overview, декабрь 2026), цены за 1M токенов:
 * - Sonnet 5.5 — $2 / $10, effort снижен до medium ради экономии;
 * - Sonnet 5   — $2 / $10, effort medium;
 * - Haiku 5.5  — от $0.10 / $0.50, по умолчанию effort medium;
 * - Haiku 4.5  — $1 / $5, без рассуждения по умолчанию.
 * Ключ — место за партой (цвет робота), а не компания модели.
 */
export const ANTHROPIC_ONLY_LINEUP: Record<AiProvider, LineupSeat> = {
  OPENAI: { name: 'Sonnet 5.5', model: 'claude-sonnet-5-5', effort: 'medium' },
  GOOGLE: { name: 'Sonnet 5', model: 'claude-sonnet-5', effort: 'medium' },
  ANTHROPIC: { name: 'Haiku 5.5', model: 'claude-haiku-5-5' },
  DEEPSEEK: { name: 'Haiku 4.5', model: 'claude-haiku-4-5' },
};
