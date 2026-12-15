/**
 * Цены моделей в долларах США за 1 млн токенов.
 *
 * Цены меняются, поэтому:
 * - здесь лежат только цены, сверенные с официальной таблицей Anthropic
 *   (Claude API, обычные запросы, ноябрь 2026);
 * - любую цену можно задать или поменять на странице «Тарых» → «Баалар»,
 *   она хранится в таблице settings под ключом `model_prices` и важнее
 *   цен из этого файла.
 * Цены моделей OpenAI, Google и DeepSeek здесь не заданы: впишите их сами,
 * пока цены нет, стоимость таких ответов не считается (показывается «—»).
 *
 * Стоимость ответа считается и сохраняется в момент ответа, поэтому новые
 * цены не меняют расходы уже прошедших прогонов.
 */

export interface ModelPrice {
  /** $ за 1 млн входных токенов */
  input: number;
  /** $ за 1 млн выходных токенов (рассуждение модели тоже выходные токены) */
  output: number;
  /**
   * Длинные запросы у некоторых моделей дороже: если входных токенов больше
   * `above`, берется эта цена.
   */
  longPrompt?: { above: number; input: number; output: number };
}

export const MODEL_PRICES_SETTING = 'model_prices';

export const DEFAULT_MODEL_PRICES: Record<string, ModelPrice> = {
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-sonnet-5': { input: 2, output: 10 },
  'claude-haiku-5-5': {
    input: 0.1,
    output: 0.5,
    longPrompt: { above: 100_000, input: 0.5, output: 2.5 },
  },
  'claude-haiku-4-5': { input: 1, output: 5 },
};

function isPrice(value: unknown): value is { input: number; output: number } {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.input === 'number' &&
    typeof v.output === 'number' &&
    v.input >= 0 &&
    v.output >= 0
  );
}

/** Цены из настроек (JSON) поверх цен по умолчанию */
export function readModelPrices(
  settingValue: string | null | undefined
): Record<string, ModelPrice> {
  const prices: Record<string, ModelPrice> = { ...DEFAULT_MODEL_PRICES };
  if (!settingValue) return prices;
  try {
    const parsed = JSON.parse(settingValue) as Record<string, unknown>;
    for (const [model, price] of Object.entries(parsed)) {
      if (!isPrice(price)) continue;
      const def = DEFAULT_MODEL_PRICES[model];
      // Та же цена, что по умолчанию, — сохраняем и надбавку за длинный запрос
      prices[model] =
        def && def.input === price.input && def.output === price.output
          ? def
          : { input: price.input, output: price.output };
    }
  } catch {
    // Испорченный JSON — остаются цены по умолчанию
  }
  return prices;
}

/** Стоимость одного ответа в $, или null, если цена модели неизвестна */
export function costOf(
  prices: Record<string, ModelPrice>,
  model: string,
  inputTokens: number,
  outputTokens: number
): number | null {
  const price = prices[model];
  if (!price) return null;
  const tier =
    price.longPrompt && inputTokens > price.longPrompt.above ? price.longPrompt : price;
  return (inputTokens * tier.input + outputTokens * tier.output) / 1_000_000;
}
