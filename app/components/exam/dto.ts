// Типы ответов API тестирования (зеркало DTO из lib/test-service.ts)

export type RunStatus = "PENDING" | "RUNNING" | "COMPLETED" | "TIMEOUT" | "FAILED";

export interface AnswerDto {
  questionId: number;
  questionNumber: number;
  selectedLabel: string | null;
  correctLabel: string | null;
  isCorrect: boolean;
  pointsEarned: number;
  latencyMs: number | null;
  reasoning: string | null;
  errorMessage: string | null;
}

export interface ParticipantDto {
  id: number;
  provider: string;
  displayName: string;
  model: string;
  status: RunStatus;
  answeredCount: number;
  correctCount: number;
  score: number;
  errorMessage: string | null;
  answers: AnswerDto[];
}

export interface SessionDto {
  id: number;
  testRunId: number;
  questionType: string;
  subjectTitle: string;
  durationSec: number;
  totalQuestions: number;
  totalPoints: number;
  status: RunStatus;
  startedAt: string;
  deadlineAt: string;
  finishedAt: string | null;
  participants: ParticipantDto[];
}

export interface QuestionRefDto {
  id: number;
  number: number;
  points: number;
  optionCount: number;
}

export interface SubjectRefDto {
  questionType: string;
  title: string;
}

export interface SessionPayload {
  session: SessionDto;
  questions: QuestionRefDto[];
  nextSubject: SubjectRefDto | null;
}

