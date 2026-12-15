import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { loadModelPrices } from '@/lib/test-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/runs/recalculate
 * Пересчитывает стоимость всех прошлых ответов по текущим ценам
 * (после того как цены поменяли на странице истории).
 */
export async function POST() {
  try {
    const prices = await loadModelPrices();
    const models = await prisma.aiParticipant.findMany({
      distinct: ['model'],
      select: { model: true },
    });

    let updated = 0;
    for (const { model } of models) {
      const price = prices[model];
      if (!price) {
        // Цены нет — стоимость неизвестна
        updated += await prisma.$executeRaw`
          UPDATE "ai_answers" a SET "cost_usd" = NULL
          FROM "ai_participants" p
          WHERE a."participant_id" = p."id" AND p."model" = ${model}`;
        continue;
      }
      const long = price.longPrompt ?? { above: 2_147_483_647, input: price.input, output: price.output };
      updated += await prisma.$executeRaw`
        UPDATE "ai_answers" a SET "cost_usd" =
          CASE WHEN a."input_tokens" > ${long.above}
            THEN (a."input_tokens" * ${long.input}::float8 + a."output_tokens" * ${long.output}::float8) / 1000000
            ELSE (a."input_tokens" * ${price.input}::float8 + a."output_tokens" * ${price.output}::float8) / 1000000
          END
        FROM "ai_participants" p
        WHERE a."participant_id" = p."id" AND p."model" = ${model}
          AND a."input_tokens" IS NOT NULL AND a."output_tokens" IS NOT NULL`;
    }

    // Суммы у участников
    await prisma.$executeRaw`
      UPDATE "ai_participants" p SET
        "input_tokens" = COALESCE(s.i, 0),
        "output_tokens" = COALESCE(s.o, 0),
        "cost_usd" = COALESCE(s.c, 0)
      FROM (
        SELECT pp."id" AS pid,
          SUM(a."input_tokens")::int AS i,
          SUM(a."output_tokens")::int AS o,
          SUM(a."cost_usd") AS c
        FROM "ai_participants" pp
        LEFT JOIN "ai_answers" a ON a."participant_id" = pp."id"
        GROUP BY pp."id"
      ) s
      WHERE p."id" = s.pid`;

    return NextResponse.json({ success: true, updated });
  } catch (error) {
    console.error('Error recalculating costs:', error);
    return NextResponse.json(
      { error: 'Failed to recalculate', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
