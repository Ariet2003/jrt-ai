import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getRun, type RunDetail } from '@/lib/runs';
import RunView from './RunView';
import { PageShell, BackLink } from '../ui';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: `Прогон №${id} · ЖРТ` };
}

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();

  let detail: RunDetail | null = null;
  let error: string | null = null;
  try {
    detail = await getRun(id);
  } catch (e) {
    error = e instanceof Error ? e.message : 'Белгисиз ката';
  }

  if (error) {
    return (
      <PageShell>
        <BackLink href="/runs">Бардык прогондор</BackLink>
        <div className="mt-6 rounded-2xl border border-white/[0.08] bg-white/[0.035] p-6">
          <p className="font-semibold text-rose-300">Маалымат базасынан окулган жок</p>
          <p className="mt-1 break-words font-mono text-xs text-white/50">{error}</p>
        </div>
      </PageShell>
    );
  }
  if (!detail) notFound();

  return <RunView detail={detail} />;
}
