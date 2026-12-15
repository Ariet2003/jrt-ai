import { NextResponse } from 'next/server';
import { getRun } from '@/lib/runs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/runs/:id — прогон целиком: предметы, вопросы, ответы и рассуждения */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: 'Invalid run id' }, { status: 400 });
  }
  try {
    const run = await getRun(id);
    if (!run) return NextResponse.json({ error: 'Run not found' }, { status: 404 });
    return NextResponse.json(run);
  } catch (error) {
    console.error('Error loading run:', error);
    return NextResponse.json(
      { error: 'Failed to load run', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
