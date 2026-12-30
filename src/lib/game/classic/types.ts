import type { Question } from '../types';

/**
 * Everything a Classic Session knows, as plain data: everyone answers every
 * question, and the teacher sees how the class did. Like the other Game
 * Modes, the teacher's tab owns it and sends each screen only what it may
 * see (see views.ts).
 */

export type ClassicSettings = {
  timerSeconds: number;
  /** Questions open with no deadline, and the teacher locks the answers. Absent (off) in games saved before it existed. */
  noTimeLimit?: boolean;
  /** Off: right or wrong only. On: points for right answers, more for quick ones. */
  scoring: boolean;
  shuffleQuestions: boolean;
  /** Each question's choices in a new order when it opens. Absent (off) in games saved before it existed. */
  shuffleAnswers: boolean;
};

export const DEFAULT_CLASSIC_SETTINGS: ClassicSettings = { timerSeconds: 20, noTimeLimit: false, scoring: false, shuffleQuestions: false, shuffleAnswers: true };

export type ClassicPlayer = {
  id: string;
  secret: string;
  nickname: string;
  points: number;
  joinedAt: number;
  connected: boolean;
};

export type ClassicPhase =
  /** Students are joining. */
  | 'LOBBY'
  /** A question is open and everyone is answering (after its Countdown, while `countdownUntil` is set). */
  | 'QUESTION'
  /** Answers are locked and the teacher is looking at the typed Short Answers that didn't match. */
  | 'CHECKING'
  /** The answer is on the board, with how many chose each. */
  | 'REVEAL'
  /** Every question is done; the Report is up. */
  | 'REPORT'
  | 'ENDED';

/** A student's answer: a choice for Multiple Choice (-1 otherwise), or the words or number they typed. */
export type ClassicAnswer = { playerId: string; choice: number; ms: number; text?: string };

export type ClassicSession = {
  mode: 'classic';
  version: 1;
  code: string;
  createdAt: number;
  /** Played with no student devices: a class review with nobody joined, paced by the teacher. */
  noDevices?: boolean;
  title: string;
  settings: ClassicSettings;
  /** In the order they're asked. */
  questions: Question[];
  players: ClassicPlayer[];
  phase: ClassicPhase;
  /** The question open or last shown, counted from 0. */
  index: number;
  /** One list of answers per question asked. */
  answers: ClassicAnswer[][];
  /** When the open question was shown, and when its answers lock. */
  openedAt: number | null;
  deadline: number | null;
  /** How long the open question's clock runs, time added included; null with no time limit. */
  limitMs?: number | null;
  /** While the Countdown runs before the open question: when it ends. Absent in games saved before it existed. */
  countdownUntil?: number | null;
  /** Per question asked: the typed answers (by match key) the teacher accepted. */
  acceptedTyped?: string[][];
  seq: number;
};

export type ClassicReport = {
  questions: {
    prompt: string;
    correct: number;
    answered: number;
    counts: number[];
    /** Short Answer and Number Answer: the right answer in words, and the typed answers grouped by frequency. */
    kind?: 'short' | 'number';
    answer?: string;
    typed?: { text: string; count: number; right: boolean; accepted: boolean }[];
  }[];
  students: { nickname: string; correct: number; answered: number; points: number }[];
};
