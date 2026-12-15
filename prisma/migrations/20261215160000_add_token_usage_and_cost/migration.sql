-- Токены и стоимость каждого ответа и суммы по участнику
ALTER TABLE "ai_answers" ADD COLUMN "input_tokens" INTEGER,
ADD COLUMN "output_tokens" INTEGER,
ADD COLUMN "cost_usd" DOUBLE PRECISION;

ALTER TABLE "ai_participants" ADD COLUMN "input_tokens" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "output_tokens" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "cost_usd" DOUBLE PRECISION NOT NULL DEFAULT 0;
