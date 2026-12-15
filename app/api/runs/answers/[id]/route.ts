import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/runs/answers/:id — полный текст ответа модели (большой, грузим по клику) */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: 'Invalid answer id' }, { status: 400 });
  }
  try {
    const answer = await prisma.aiAnswer.findUnique({
      where: { id },
      select: { id: true, rawResponse: true },
    });
    if (!answer) return NextResponse.json({ error: 'Answer not found' }, { status: 404 });
    return NextResponse.json(answer);
  } catch (error) {
    console.error('Error loading answer:', error);
    return NextResponse.json(
      { error: 'Failed to load answer', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
