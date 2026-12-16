import { SUBJECTS } from '@/lib/test-config';
import type { RunStandings } from '@/lib/runs';
import { approxZhrtScore } from '@/lib/zhrt-score';
import type { SessionDto } from '../exam/dto';
import { PROVIDER_BRANDS, SEAT_ORDER, brandFor } from './brand';

/** Короткие подписи предметов для узких ячеек таблицы */
export const SECTION_SHORT: Record<string, string> = {
  MAT1: 'Мат 1',
  MAT2: 'Мат 2',
  ANALOGY: 'Окшош',
  READING_COMPREHENSION: 'Окуу',
  GRAMMAR: 'Грамм',
};

export interface LeaderboardSection {
  questionType: string;
  short: string;
  totalPoints: number;
  /** pending — еще не начат, live — идет сейчас, done — закрыт */
  state: 'pending' | 'live' | 'done';
}

export interface LeaderboardRow {
  provider: string;
  name: string;
  accent: string;
  /** Баллы за все начатые предметы */
  total: number;
  correct: number;
  /** Баллы по предметам в порядке экзамена; null — предмет не начат */
  sections: (number | null)[];
  /** Лучший результат по предмету (при равенстве лидеров несколько) */
  leads: boolean[];
  /** Место: равные баллы и число верных ответов делят место */
  rank: number;
  leader: boolean;
  /** Болжолдуу ЖРТ баллы по начатым предметам (не официальный, см. lib/zhrt-score.ts) */
  zhrt: number | null;
}

export interface LeaderboardInfo {
  sections: LeaderboardSection[];
  /** Строки по местам: первое место первым */
  rows: LeaderboardRow[];
  /** Максимум баллов за начатые предметы */
  possible: number;
  /** Сколько предметов начато */
  started: number;
  /** Короткое имя предмета, который идет сейчас */
  liveShort: string | null;
}

interface SectionData {
  totalPoints: number;
  live: boolean;
  seats: Map<string, { name: string; score: number; correct: number }>;
}

/**
 * Собирает таблицу лидеров: закрытые предметы берет с сервера,
 * текущий предмет — из живого состояния страницы (обновляется с каждым ответом).
 */
export function buildLeaderboard(
  standings: RunStandings | null,
  session: SessionDto | null,
  names: Partial<Record<string, string>>
): LeaderboardInfo {
  const data = new Map<string, SectionData>();
  const sameRun = !!standings && !!session && standings.runId === session.testRunId;

  if (sameRun && standings) {
    for (const section of standings.sections) {
      data.set(section.questionType, {
        totalPoints: section.totalPoints,
        live: section.status === 'RUNNING',
        seats: new Map(
          section.seats.map((seat) => [seat.provider, { name: seat.displayName, score: seat.score, correct: seat.correct }])
        ),
      });
    }
  }

  // Текущий предмет — из состояния страницы. Удаленный на сервере предмет
  // (ни одного ответа без ошибки) в таблицу не возвращаем.
  if (session && (!sameRun || session.status === 'RUNNING' || data.has(session.questionType))) {
    data.set(session.questionType, {
      totalPoints: session.totalPoints,
      live: session.status === 'RUNNING',
      seats: new Map(
        session.participants.map((p) => [p.provider, { name: p.displayName, score: p.score, correct: p.correctCount }])
      ),
    });
  }

  const sections: LeaderboardSection[] = SUBJECTS.map((subject) => {
    const entry = data.get(subject.questionType);
    return {
      questionType: subject.questionType,
      short: SECTION_SHORT[subject.questionType] ?? subject.title,
      totalPoints: entry?.totalPoints ?? 0,
      state: !entry ? 'pending' : entry.live ? 'live' : 'done',
    };
  });

  const best = SUBJECTS.map((subject) => {
    const entry = data.get(subject.questionType);
    if (!entry) return 0;
    return Math.max(0, ...[...entry.seats.values()].map((seat) => seat.score));
  });

  const rows = SEAT_ORDER.map((provider) => {
    let name: string | undefined = names[provider];
    let total = 0;
    let correct = 0;
    const scores = SUBJECTS.map((subject) => {
      const seat = data.get(subject.questionType)?.seats.get(provider);
      if (!seat) return data.has(subject.questionType) ? 0 : null;
      name = name ?? seat.name;
      total += seat.score;
      correct += seat.correct;
      return seat.score;
    });
    return {
      provider,
      name: name ?? PROVIDER_BRANDS[provider].name,
      accent: brandFor(provider).accent,
      total,
      correct,
      sections: scores,
      leads: scores.map((score, i) => score !== null && best[i] > 0 && score === best[i]),
      rank: 0,
      leader: false,
      zhrt: null as number | null,
    };
  });

  for (const row of rows) {
    row.rank = 1 + rows.filter((o) => o.total > row.total || (o.total === row.total && o.correct > row.correct)).length;
    row.leader = row.rank === 1 && row.total > 0;
  }
  const possible = sections.reduce((sum, s) => sum + (s.state === 'pending' ? 0 : s.totalPoints), 0);
  for (const row of rows) row.zhrt = approxZhrtScore(row.total, possible);
  rows.sort((a, b) => a.rank - b.rank || SEAT_ORDER.indexOf(a.provider) - SEAT_ORDER.indexOf(b.provider));

  const live = sections.find((s) => s.state === 'live');
  return {
    sections,
    rows,
    possible,
    started: sections.filter((s) => s.state !== 'pending').length,
    liveShort: live?.short ?? null,
  };
}
