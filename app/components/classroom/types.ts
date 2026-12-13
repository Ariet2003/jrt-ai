import type { ProviderKey } from './brand';

/** Состояние агента, которое отражает 3D-модель */
export type AgentMood =
  | 'idle' // ждет старта
  | 'thinking' // решает вопрос
  | 'done' // закончил предмет
  | 'timeout' // время вышло
  | 'failed' // ошибка / нет API ключа
  | 'winner'; // лучший результат по предмету

export type AnswerFlash = 'correct' | 'wrong' | 'error';

export interface AgentVisual {
  provider: ProviderKey;
  name: string;
  model: string;
  mood: AgentMood;
  /** Номер вопроса, который решается сейчас */
  currentQuestion: number | null;
  answered: number;
  total: number;
  score: number;
  /** Результат последнего ответа и момент его получения (Date.now()) */
  lastFlash: AnswerFlash | null;
  lastFlashAt: number;
}

export interface BoardInfo {
  title: string;
  subtitle: string;
  timer: string;
  /** Последняя минута — таймер подсвечивается красным */
  urgent: boolean;
}
