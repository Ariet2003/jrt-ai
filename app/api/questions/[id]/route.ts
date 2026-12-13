import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { labelForIndex } from '@/lib/ai/grading';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/questions/[id]
 * Один вопрос с вариантами — для панели агента (что он решал и что выбрал).
 */
export async function GET(
  _request: Request,
  ctx: RouteContext<'/api/questions/[id]'>
) {
  const { id } = await ctx.params;
  const questionId = Number(id);

  if (!Number.isInteger(questionId) || questionId <= 0) {
    return NextResponse.json({ error: 'Invalid question id' }, { status: 400 });
  }

  try {
    const question = await prisma.question.findUnique({
      where: { id: questionId },
      include: {
        options: { orderBy: { id: 'asc' } },
        readingText: true,
      },
    });

    if (!question) {
      return NextResponse.json({ error: 'Question not found' }, { status: 404 });
    }

    return NextResponse.json({
      id: question.id,
      questionType: question.questionType,
      questionText: question.questionText,
      imageUrl: question.imageUrl,
      points: question.points,
      readingText: question.readingText?.text ?? null,
      options: question.options.map((option, index) => ({
        id: option.id,
        label: labelForIndex(index),
        textValue: option.textValue,
        imageUrl: option.imageUrl,
        isCorrect: option.isCorrect,
      })),
    });
  } catch (error) {
    console.error('Error fetching question:', error);
    return NextResponse.json(
      {
        error: 'Failed to fetch question',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
