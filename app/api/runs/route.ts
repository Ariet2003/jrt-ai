import { NextResponse } from 'next/server';
import { listRuns } from '@/lib/runs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/runs — все прогоны (новые сверху) с баллами, токенами и расходами */
export async function GET() {
  try {
    return NextResponse.json({ runs: await listRuns() });
  } catch (error) {
    console.error('Error listing runs:', error);
    return NextResponse.json(
      { error: 'Failed to list runs', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
