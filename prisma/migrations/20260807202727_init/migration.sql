-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('MAT1', 'MAT2', 'ANALOGY', 'READING_COMPREHENSION', 'GRAMMAR');

-- CreateTable
CREATE TABLE "questions" (
    "id" SERIAL NOT NULL,
    "image_url" TEXT,
    "question_type" "QuestionType" NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 1,
    "reading_text_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reading_texts" (
    "id" SERIAL NOT NULL,
    "text" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reading_texts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "options" (
    "id" SERIAL NOT NULL,
    "question_id" INTEGER NOT NULL,
    "text_value" TEXT,
    "image_url" TEXT,
    "is_correct" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "options_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "options_question_id_idx" ON "options"("question_id");

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_reading_text_id_fkey" FOREIGN KEY ("reading_text_id") REFERENCES "reading_texts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "options" ADD CONSTRAINT "options_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
