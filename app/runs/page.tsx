import type { Metadata } from 'next';
import { listRuns, type RunSummary } from '@/lib/runs';
import { loadModelPrices } from '@/lib/test-service';
import { DEFAULT_MODEL_PRICES, type ModelPrice } from '@/lib/ai/pricing';
import { ANTHROPIC_ONLY_LINEUP } from '@/lib/ai/lineup';
import { PROVIDER_SETTINGS } from '@/lib/ai/providers';
import RunsList from './RunsList';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Прогондордун тарыхы · ЖРТ',
};

export default async function RunsPage() {
  let runs: RunSummary[] = [];
  let prices: Record<string, ModelPrice> = { ...DEFAULT_MODEL_PRICES };
  let error: string | null = null;

  try {
    [runs, prices] = await Promise.all([listRuns(), loadModelPrices()]);
  } catch (e) {
    error = e instanceof Error ? e.message : 'Белгисиз ката';
  }

  // Модели для окна цен: из прогонов, из состава по умолчанию и с ценами
  const models = new Set<string>(Object.keys(prices));
  for (const seat of Object.values(ANTHROPIC_ONLY_LINEUP)) models.add(seat.model);
  for (const meta of Object.values(PROVIDER_SETTINGS)) models.add(meta.fallbackModel);
  for (const run of runs) for (const seat of run.seats) for (const m of seat.models) models.add(m);

  return (
    <RunsList
      runs={runs}
      error={error}
      prices={prices}
      defaultPrices={DEFAULT_MODEL_PRICES}
      models={[...models].sort()}
    />
  );
}
