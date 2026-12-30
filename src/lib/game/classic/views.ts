import { reportOf } from './engine';
import type { ClassicPhase, ClassicReport, ClassicSession } from './types';
import { richShown, type RichQuestion } from '../../rich/text';
import { answerText, groupTyped, isRight, type TypedGroup } from '../answers';

/**
 * What a Classic screen may see. While the class answers, nobody gets the
 * right answer or anyone else's choice, only how many have answered. The
 * reveal shows how many chose each answer, never who. The Report goes to the
 * teacher's screen alone; each student sees only their own results.
 */

export type ClassicView = {
  mode: 'classic';
  seq: number;
  code: string;
  title: string;
  phase: ClassicPhase;
  /** Played with no student devices, so there are no answers to count. */
  noDevices: boolean;
  scoring: boolean;
  roster: { id: string; nickname: string; connected: boolean }[];
  /** Ms left of the Countdown before the open question, measured when this view was made; null when it isn't running. */
  countdownMs: number | null;
  /** While the teacher checks typed answers: the misses, grouped with counts (teacher's screen only). */
  checking: null | { misses: TypedGroup[] };
  question: null | {
    /** Counted from 1. */
    number: number;
    total: number;
    /** Absent for Multiple Choice. */
    kind: 'short' | 'number' | null;
    prompt: string;
    choices: string[];
    /** Short Answer and Number Answer, once revealed: the right answer in words. */
    answerText: string | null;
    /** Short Answer and Number Answer, once revealed: what the class typed, grouped (teacher's screen only). */
    typed: TypedGroup[] | null;
    /** The words' Rich Text, when they have any; only while they're shown, with the explanation once revealed. */
    rich: RichQuestion | null;
    answered: number;
    /** Students who can answer it. */
    answering: number;
    remainingMs: number | null;
    correct: number | null;
    counts: number[] | null;
    explanation: string | null;
  };
  report: ClassicReport | null;
  /** Only in a student's view. */
  me?: {
    id: string;
    nickname: string;
    canAnswer: boolean;
    answer: number | null;
    /** What they typed, for a Short Answer or Number Answer. */
    text: string | null;
    /** Null until the answer shows. */
    right: boolean | null;
    correctSoFar: number;
    asked: number;
    points: number;
  };
};

export function buildClassicView(session: ClassicSession, options: { now: number; viewerId?: string }): ClassicView {
  const s = session;
  const question = s.questions[s.index];
  const answers = s.answers[s.index] ?? [];
  const countdownMs = s.phase === 'QUESTION' && s.countdownUntil != null && options.now < s.countdownUntil ? s.countdownUntil - options.now : null;
  const shown = (s.phase === 'QUESTION' && countdownMs === null) || s.phase === 'REVEAL' || s.phase === 'CHECKING';
  const revealed = s.phase === 'REVEAL';
  const accepted = s.acceptedTyped?.[s.index] ?? [];
  const view: ClassicView = {
    mode: 'classic',
    seq: s.seq,
    code: s.code,
    title: s.title,
    phase: s.phase,
    noDevices: !!s.noDevices,
    scoring: s.settings.scoring,
    roster: s.players.map((p) => ({ id: p.id, nickname: p.nickname, connected: p.connected })),
    countdownMs,
    checking: null,
    question:
      shown && question
        ? {
            number: s.index + 1,
            total: s.questions.length,
            kind: question.kind ?? null,
            prompt: question.prompt,
            choices: question.choices,
            answerText: revealed && question.kind ? answerText(question) : null,
            typed:
              revealed && question.kind && !options.viewerId
                ? groupTyped(question, answers.map((a) => ({ text: a.text, at: a.ms })), accepted)
                : null,
            rich: richShown(question, true, !!revealed),
            answered: answers.length,
            answering: s.players.filter((p) => p.connected || answers.some((a) => a.playerId === p.id)).length,
            remainingMs: s.phase === 'QUESTION' && s.deadline !== null ? Math.max(0, s.deadline - options.now) : null,
            correct: revealed ? question.correct : null,
            counts: revealed ? question.choices.map((_, c) => answers.filter((a) => a.choice === c).length) : null,
            explanation: revealed ? question.explanation?.trim() || null : null,
          }
        : null,
    report: null,
  };
  const viewer = options.viewerId ? s.players.find((p) => p.id === options.viewerId) : undefined;
  if (!viewer) {
    view.report = s.phase === 'REPORT' || s.phase === 'ENDED' ? reportOf(s) : null;
    if (s.phase === 'CHECKING' && question)
      view.checking = { misses: groupTyped(question, answers.map((a) => ({ text: a.text, at: a.ms }))).filter((g) => !g.right) };
    return view;
  }
  const mine = answers.find((a) => a.playerId === viewer.id);
  const results = s.answers
    .map((list, i) => ({ answer: list.find((a) => a.playerId === viewer.id), question: s.questions[i], i, accepted: s.acceptedTyped?.[i] ?? [] }))
    // The open question doesn't count until its answer shows.
    .filter(({ i }) => !((s.phase === 'QUESTION' || s.phase === 'CHECKING') && i === s.index));
  view.me = {
    id: viewer.id,
    nickname: viewer.nickname,
    // An answer can change until the answers lock.
    canAnswer: s.phase === 'QUESTION' && countdownMs === null,
    answer: shown ? (mine?.choice ?? null) : null,
    text: shown ? (mine?.text ?? null) : null,
    right: revealed && mine ? isRight(question, mine, accepted) : null,
    correctSoFar: results.filter(({ answer, question: q, accepted: a }) => isRight(q, answer, a)).length,
    asked: results.length,
    points: viewer.points,
  };
  return view;
}
