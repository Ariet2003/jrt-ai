/**
 * Удаление прогонов из своей базы.
 *
 * По умолчанию только показывает, что будет удалено, и ничего не меняет:
 *   npm run runs:delete
 * Удалить на самом деле:
 *   npm run runs:delete -- --yes
 * Только прогоны, начатые раньше указанного времени (по умолчанию — сейчас):
 *   npm run runs:delete -- --before 2026-12-15T15:00:00+06:00 --yes
 *
 * Предметы, участники и ответы прогона удаляются вместе с ним (ON DELETE CASCADE).
 * Строка подключения берется из DATABASE_URL (.env.local или .env).
 */
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

config({ path: ['.env.local', '.env'], quiet: true });

function parseArgs(argv: string[]) {
  let yes = false;
  let before = new Date();
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--yes' || arg === '-y') {
      yes = true;
    } else if (arg === '--before') {
      const value = argv[i + 1];
      const date = value ? new Date(value) : null;
      if (!date || Number.isNaN(date.getTime())) {
        throw new Error(`--before: дата туура эмес: ${value ?? '(жок)'}`);
      }
      before = date;
      i += 1;
    } else if (arg === '--help' || arg === '-h') {
      console.log('npm run runs:delete [-- --before <ISO-дата>] [-- --yes]');
      process.exit(0);
    } else {
      throw new Error(`Белгисиз параметр: ${arg}`);
    }
  }
  return { yes, before };
}

const dateFormat = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Asia/Bishkek',
  dateStyle: 'short',
  timeStyle: 'medium',
});

async function main() {
  const { yes, before } = parseArgs(process.argv.slice(2));

  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL табылган жок (.env.local же .env файлын текшериңиз)');
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    const runs = await prisma.testRun.findMany({
      where: { startedAt: { lt: before } },
      orderBy: { id: 'asc' },
      select: {
        id: true,
        status: true,
        startedAt: true,
        sessions: {
          select: {
            participants: {
              select: { costUsd: true, _count: { select: { answers: true } } },
            },
          },
        },
      },
    });

    console.log(`Чейин: ${dateFormat.format(before)} (Бишкек убактысы)`);
    if (runs.length === 0) {
      console.log('Өчүрө турган прогон жок.');
      return;
    }

    const rows = runs.map((run) => {
      const participants = run.sessions.flatMap((s) => s.participants);
      return {
        id: run.id,
        башталды: dateFormat.format(run.startedAt),
        статус: run.status,
        предмет: run.sessions.length,
        жооп: participants.reduce((sum, p) => sum + p._count.answers, 0),
        'чыгым $': Number(participants.reduce((sum, p) => sum + p.costUsd, 0).toFixed(4)),
      };
    });
    console.table(rows);

    if (!yes) {
      console.log(`\n${runs.length} прогон өчүрүлөт. Азырынча эч нерсе өзгөргөн жок.`);
      console.log('Чындап өчүрүү үчүн: npm run runs:delete -- --yes');
      return;
    }

    const result = await prisma.testRun.deleteMany({
      where: { id: { in: runs.map((run) => run.id) } },
    });
    console.log(`\nӨчүрүлдү: ${result.count} прогон (предметтери, катышуучулары жана жооптору менен).`);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
