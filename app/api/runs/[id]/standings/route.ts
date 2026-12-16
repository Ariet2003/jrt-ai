import { NextResponse } from 'next/server';
import { getRunStandings } from '@/lib/runs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/runs/:id/standings — баллы участников по предметам прогона (таблица лидеров) */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: 'Invalid run id' }, { status: 400 });
  }
  try {
    const standings = await getRunStandings(id);
    if (!standings) return NextResponse.json({ error: 'Run not found' }, { status: 404 });
    return NextResponse.json(standings);
  } catch (error) {
    console.error('Error loading standings:', error);
    return NextResponse.json(
      { error: 'Failed to load standings', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
