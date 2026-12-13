import { NextResponse } from 'next/server';
import { loadCredentials } from '@/lib/test-service';

// Состав участников без API ключей: имена и модели для 3D-класса до старта теста
export async function GET() {
  try {
    const credentials = await loadCredentials();
    return NextResponse.json(
      credentials.map((c) => ({
        provider: c.provider,
        name: c.displayName,
        model: c.model,
        hasKey: Boolean(c.apiKey),
      }))
    );
  } catch (error) {
    console.error('Error loading lineup:', error);
    return NextResponse.json({ error: 'Failed to load lineup' }, { status: 500 });
  }
}
