import type { Question } from './types';

/**
 * Answer Kinds: how a question is answered. Multiple Choice picks one of the
 * given choices; a Short Answer is typed and matches one of its Accepted
 * Answers; a Number Answer is typed and counts when its value equals the
 * correct number, or comes within the Margin. Every Game Mode judges typed
 * answers through here, so the same answer is right or wrong everywhere.
 */

export type AnswerKind = 'choice' | 'short' | 'number';

/** One correct number, and how far off still counts. */
export type NumberAnswer = { value: number; margin?: number };

/** The most a typed answer may be. */
export const TYPED_MAX = 80;

export const kindOf = (q: Pick<Question, 'kind'>): AnswerKind => q.kind ?? 'choice';
export const isTyped = (q: Pick<Question, 'kind'>): boolean => !!q.kind;

export const KIND_LABEL: Record<AnswerKind, string> = { choice: 'Multiple Choice', short: 'Short Answer', number: 'Number Answer' };

/**
 * What two typed answers are compared by: no capitals, spacing or
 * punctuation. "Abe  Lincoln!" and "abe lincoln" both read "abelincoln".
 * Accents and letters in other alphabets stay as they are.
 */
export function matchKey(text: string): string {
  return text
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '');
}

/** A typed answer tidied for showing and sending: trimmed, single-spaced, at most TYPED_MAX characters. */
export function cleanTyped(text: unknown): string {
  return String(text ?? '')
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, TYPED_MAX);
}

const NUMBER = String.raw`(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?`;
const MIXED = new RegExp(String.raw`^(\d+)\s+(\d+)\s*/\s*(\d+)`);
const FRACTION = new RegExp(String.raw`^(${NUMBER})\s*/\s*(${NUMBER})`, 'i');
const DECIMAL = new RegExp(String.raw`^${NUMBER}`, 'i');

/**
 * The value a typed number means, or null when it isn't one. Different ways
 * of writing the same value read the same: 0.5, .5 and 1/2; 1,200 and 1200;
 * 1 1/2 and 1.5. A minus may be "-" or "−". Units after the number ("12 cm",
 * "50%") and a currency sign before it ("$5") are ignored.
 */
export function parseNumber(input: string): number | null {
  let text = String(input ?? '')
    .normalize('NFKC')
    .trim()
    .replace(/[−‒–—﹣－]/g, '-')
    .replace(/^[$€£¥₹]\s*/, '');
  let sign = 1;
  const signed = /^([+-])\s*/.exec(text);
  if (signed) {
    if (signed[1] === '-') sign = -1;
    text = text.slice(signed[0].length).replace(/^[$€£¥₹]\s*/, '');
  }
  // Thousands separated by commas or thin spaces: 1,200 and 12 000 000.
  text = text.replace(/^(\d{1,3})((?:[,   ]\d{3})+)(?!\d)/, (_, head: string, rest: string) => head + rest.replace(/[,   ]/g, ''));
  // A lone decimal comma: 0,5.
  text = text.replace(/^(\d+),(\d+)(?![\d,])/, '$1.$2');
  let value: number;
  let rest: string;
  const mixed = MIXED.exec(text);
  const fraction = FRACTION.exec(text);
  const decimal = DECIMAL.exec(text);
  if (mixed) {
    const [whole, top, bottom] = [Number(mixed[1]), Number(mixed[2]), Number(mixed[3])];
    if (!bottom) return null;
    value = whole + top / bottom;
    rest = text.slice(mixed[0].length);
  } else if (fraction) {
    const bottom = Number(fraction[2]);
    if (!bottom) return null;
    value = Number(fraction[1]) / bottom;
    rest = text.slice(fraction[0].length);
  } else if (decimal) {
    value = Number(decimal[0]);
    rest = text.slice(decimal[0].length);
  } else return null;
  // What follows must be a unit, not more digits: "12 cm" and "50%" are fine, "12 13" isn't.
  if (/^\s*[\d.,/]/.test(rest)) return null;
  if (!Number.isFinite(value)) return null;
  return sign * value + 0;
}

/** Whether a value counts for a Number Answer: equal to one of its numbers, or within that number's Margin. */
export function numberMatches(value: number, numbers: NumberAnswer[]): boolean {
  return numbers.some((n) => {
    const slack = Math.abs(n.margin ?? 0);
    const scale = Math.max(1, Math.abs(n.value), Math.abs(value));
    return Math.abs(value - n.value) <= slack + 1e-9 * scale;
  });
}

/** A number written for people: 1200 → "1,200", 0.5 → "0.5", -3 → "−3". */
export function formatNumber(value: number): string {
  const text = Number.isInteger(value)
    ? value.toLocaleString('en-US')
    : value.toLocaleString('en-US', { maximumFractionDigits: 6 });
  return text.replace(/^-/, '−');
}

/** What a typed answer is grouped by: its match key, or its value for a Number Answer. Null when it can't be read. */
export function typedKey(q: Pick<Question, 'kind'>, text: string): string | null {
  if (q.kind === 'number') {
    const value = parseNumber(text);
    return value === null ? null : String(value);
  }
  const key = matchKey(text);
  return key || null;
}

/** Whether a typed Short Answer matches one of the question's Accepted Answers (or one the teacher accepted, by key). */
export function shortMatches(text: string, accepted: string[], extra: readonly string[] = []): boolean {
  const key = matchKey(text);
  if (!key) return false;
  return accepted.some((a) => matchKey(a) === key) || extra.includes(key);
}

/**
 * Whether a typed answer is right for a Short Answer or Number Answer.
 * `extra` holds the keys of typed answers the teacher accepted.
 */
export function typedRight(q: Question, text: string | null | undefined, extra: readonly string[] = []): boolean {
  if (text == null) return false;
  if (q.kind === 'number') {
    const value = parseNumber(text);
    return value !== null && numberMatches(value, q.numbers ?? []);
  }
  if (q.kind === 'short') return shortMatches(text, q.accepted ?? [], extra);
  return false;
}

/** What a student gave: a choice for Multiple Choice, or typed words. */
export type Response = { choice?: number | null; text?: string | null };

/** Whether an answer is right, whatever the question's Answer Kind. */
export function isRight(q: Question, response: Response | null | undefined, extra: readonly string[] = []): boolean {
  if (!response) return false;
  if (isTyped(q)) return typedRight(q, response.text, extra);
  return response.choice != null && response.choice === q.correct;
}

/** The right answer in words, for a reveal: "Abraham Lincoln (or Lincoln)", "12 (± 0.5)". */
export function answerText(q: Question): string {
  if (q.kind === 'short') {
    const [first, ...others] = (q.accepted ?? []).filter((a) => a.trim());
    if (!first) return '';
    return others.length ? `${first} (or ${others.join(', ')})` : first;
  }
  if (q.kind === 'number') {
    return (q.numbers ?? [])
      .map((n) => (n.margin ? `${formatNumber(n.value)} (± ${formatNumber(Math.abs(n.margin))})` : formatNumber(n.value)))
      .join(' or ');
  }
  return q.choices[q.correct] ?? '';
}

/** Typed answers grouped by what they mean, most common first: "abe lincon ×3". */
export type TypedGroup = {
  key: string;
  /** How the first student to type it wrote it. */
  text: string;
  count: number;
  right: boolean;
  /** When it was first typed, to settle ties. */
  first: number;
};

/**
 * Typed answers grouped the way a Team or the teacher sees them: the same
 * words (or the same value, for a Number Answer) counted together, most
 * common first and a tie going to the one typed first. Answers that can't be
 * read (an empty box, a number that isn't one) are left out.
 */
export function groupTyped(
  q: Question,
  answers: { text?: string | null; at: number }[],
  extra: readonly string[] = [],
): TypedGroup[] {
  const groups = new Map<string, TypedGroup>();
  for (const a of [...answers].sort((x, y) => x.at - y.at)) {
    if (a.text == null) continue;
    const key = typedKey(q, a.text);
    if (key === null) continue;
    const group = groups.get(key);
    if (group) group.count++;
    else groups.set(key, { key, text: a.text, count: 1, right: typedRight(q, a.text, extra), first: a.at });
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || a.first - b.first);
}

/** The typed Short Answers a teacher should look at: the misses, grouped with counts. */
export function missesToReview(q: Question, answers: { text?: string | null; at: number }[]): TypedGroup[] {
  if (q.kind !== 'short') return [];
  return groupTyped(q, answers).filter((g) => !g.right);
}

/** A Question's answer fields, checked: what a Short Answer or Number Answer needs to be playable. */
export function answerProblem(q: Pick<Question, 'kind' | 'choices' | 'correct' | 'accepted' | 'numbers'>): string | null {
  if (q.kind === 'short') return (q.accepted ?? []).some((a) => matchKey(a)) ? null : 'Add an Accepted Answer.';
  if (q.kind === 'number') return (q.numbers ?? []).some((n) => Number.isFinite(n.value)) ? null : 'Type the correct number.';
  if (q.choices.length < 2) return 'Add at least two choices.';
  if (q.correct < 0 || q.correct >= q.choices.length) return 'Mark the right answer.';
  return null;
}

/**
 * A Team's typed answers, settled for a Number Answer: the value most members
 * typed (equal values counted together, so 0.5 and 1/2 agree), a tie going to
 * the value typed first. Null when nobody typed a number.
 */
export function teamNumber(q: Question, typed: { text?: string | null; at: number }[]): TypedGroup | null {
  return groupTyped(q, typed)[0] ?? null;
}

/**
 * A Team's vote among the answers its members typed: the most votes wins, a
 * tie going to the answer typed first. With no votes, the answer most members
 * typed (again, a tie to the one typed first). `options` comes from groupTyped.
 */
export function voteWinner(options: TypedGroup[], picks: { key: string }[]): TypedGroup | null {
  if (!options.length) return null;
  const votes = new Map(options.map((o) => [o.key, 0]));
  for (const pick of picks) if (votes.has(pick.key)) votes.set(pick.key, votes.get(pick.key)! + 1);
  const most = Math.max(...votes.values());
  if (most === 0) return options[0];
  return options.filter((o) => votes.get(o.key) === most).sort((a, b) => a.first - b.first)[0];
}
