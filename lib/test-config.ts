import type { QuestionType } from '@prisma/client';

/** Метки вариантов ответа в кыргызской нумерации */
export const OPTION_LABELS = ['А', 'Б', 'В', 'Г', 'Д'] as const;

export interface SubjectConfig {
  /** Название предмета (как в UI и в /api/questions) */
  title: string;
  /** Тип вопроса в БД */
  questionType: QuestionType;
  /** Лимит времени в минутах */
  durationMin: number;
}

/** Предметы в порядке прохождения экзамена */
export const SUBJECTS: SubjectConfig[] = [
  { title: 'Математика 1', questionType: 'MAT1', durationMin: 30 },
  { title: 'Математика 2', questionType: 'MAT2', durationMin: 60 },
  {
    title: 'Окшоштуктар жана сүйлөмдөрдү толуктоо',
    questionType: 'ANALOGY',
    durationMin: 30,
  },
  {
    title: 'Окуп жана түшүнүү',
    questionType: 'READING_COMPREHENSION',
    durationMin: 60,
  },
  {
    title: 'Кыргыз тилинин практикалык грамматикасы',
    questionType: 'GRAMMAR',
    durationMin: 35,
  },
];

export function getSubjectByType(
  questionType: QuestionType
): SubjectConfig | undefined {
  return SUBJECTS.find((s) => s.questionType === questionType);
}

export function getSubjectIndex(questionType: QuestionType): number {
  return SUBJECTS.findIndex((s) => s.questionType === questionType);
}

/** Следующий предмет после указанного, либо null если экзамен закончен */
export function getNextSubject(
  questionType: QuestionType
): SubjectConfig | null {
  const index = getSubjectIndex(questionType);
  if (index === -1) return null;
  return SUBJECTS[index + 1] ?? null;
}
