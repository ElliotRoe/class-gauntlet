import { answerProblem, cleanTyped, matchKey, TYPED_MAX, type NumberAnswer } from '../game/answers';
import type { Question } from '../game/types';
import { fromPlain, hasContent, hasPictureNote, isPlain, plainOf, type RichText } from '../rich/text';
import { mathFromText } from '../rich/text-math';

const filled = (plain: string, rich: RichText | undefined) => (rich ? hasContent(rich) : !!plain.trim());

/** What stops a question from being saved, as a teacher would fix it. */
export function questionProblems(q: Question): string[] {
  const problems: string[] = [];
  if (!filled(q.prompt, q.rich?.prompt)) problems.push('Write the question.');
  // A Short Answer or Number Answer is checked the way every Game Mode reads it.
  if (q.kind) {
    const problem = answerProblem(q);
    return problem ? [...problems, problem] : problems;
  }
  const choices = q.choices.map((c) => c.trim());
  if (choices.length < 2) problems.push('Give at least two answers.');
  else if (choices.some((c, i) => !filled(c, q.rich?.choices[i]))) problems.push('Fill in every answer, or remove the empty one.');
  else {
    // A choice with a picture or formatting is told apart by all of it, not just its words.
    const keys = choices.map((c, i) => {
      const rich = q.rich?.choices[i];
      return rich && !isPlain(rich) ? JSON.stringify(rich) : c;
    });
    if (new Set(keys).size !== keys.length) problems.push('Two answers are the same.');
  }
  if (choices.length >= 2 && !(q.correct >= 0 && q.correct < choices.length)) problems.push('Mark the right answer.');
  return problems;
}

/** A Short Answer's one Accepted Answer from the words a file suggests, or why there can't be one. */
export function acceptedFrom(suggested: string): { accepted: string } | { problem: string } {
  const text = suggested.replace(/\s+/g, ' ').trim();
  if (!text) return { problem: 'it is a short answer question with no answer given, so a typed answer has nothing to match.' };
  if (text.length > TYPED_MAX) return { problem: `its answer is longer than the ${TYPED_MAX} characters a student can type.` };
  return { accepted: text };
}

/** Accepted Answers as they're kept: tidied, with no empty ones and none that match another. */
export function cleanAccepted(accepted: readonly string[] | undefined): string[] {
  const kept: string[] = [];
  for (const answer of accepted ?? []) {
    const text = cleanTyped(answer);
    if (matchKey(text) && !kept.some((k) => matchKey(k) === matchKey(text))) kept.push(text);
  }
  return kept;
}

/** A Number Answer's numbers as they're kept: real numbers only, a Margin only when it's more than nothing. */
export function cleanNumbers(numbers: readonly NumberAnswer[] | undefined): NumberAnswer[] {
  const kept: NumberAnswer[] = [];
  for (const n of numbers ?? []) {
    const value = Number(n?.value);
    if (!Number.isFinite(value)) continue;
    const margin = Math.abs(Number(n.margin));
    const number = Number.isFinite(margin) && margin > 0 ? { value: value + 0, margin } : { value: value + 0 };
    if (!kept.some((k) => k.value === number.value && k.margin === number.margin)) kept.push(number);
  }
  return kept;
}

/**
 * A question as it's kept: trimmed, without an empty explanation or Topic
 * list. Its plain text follows its Rich Text, which it keeps only when that
 * says more than plain text could. A Short Answer or Number Answer keeps no
 * choices, only its Accepted Answers or its numbers.
 */
export function cleanQuestion(q: Question): Question {
  const typed = q.kind === 'short' || q.kind === 'number' ? q.kind : undefined;
  const rich = q.rich && (typed ? { ...q.rich, choices: [] } : q.rich);
  const prompt = rich ? plainOf(rich.prompt) : q.prompt.trim();
  const choices = typed ? [] : rich ? rich.choices.map(plainOf) : q.choices.map((c) => c.trim());
  const explanation = rich ? (rich.explanation && hasContent(rich.explanation) ? plainOf(rich.explanation) : '') : q.explanation?.trim();
  const richer = rich && ![rich.prompt, ...rich.choices, ...(explanation ? [rich.explanation!] : [])].every(isPlain);
  return {
    id: q.id,
    prompt,
    ...(typed ? { kind: typed } : {}),
    choices,
    correct: typed ? -1 : q.correct,
    ...(typed === 'short' ? { accepted: cleanAccepted(q.accepted) } : {}),
    ...(typed === 'number' ? { numbers: cleanNumbers(q.numbers) } : {}),
    ...(explanation ? { explanation } : {}),
    ...(q.topics?.length ? { topics: q.topics } : {}),
    ...(richer
      ? { rich: { prompt: rich.prompt, choices: rich.choices, ...(explanation ? { explanation: rich.explanation } : {}) } }
      : {}),
  };
}

/** Whether a question still has a Picture Note where a Picture should go. */
export function needsPicture(q: Question): boolean {
  const fields = q.rich ? [q.rich.prompt, ...q.rich.choices, q.rich.explanation] : [q.prompt, ...q.choices, q.explanation];
  return fields.some((field) => hasPictureNote(field));
}

/** The question with math written as `$…$` text turned into math, or null when it has none. */
export function withTextMathAsMath(q: Question): Question | null {
  const rich = q.rich ?? { prompt: fromPlain(q.prompt), choices: q.choices.map(fromPlain), ...(q.explanation ? { explanation: fromPlain(q.explanation) } : {}) };
  const next = {
    prompt: mathFromText(rich.prompt),
    choices: rich.choices.map(mathFromText),
    ...(rich.explanation ? { explanation: mathFromText(rich.explanation) } : {}),
  };
  if (JSON.stringify(next) === JSON.stringify(rich)) return null;
  return cleanQuestion({ ...q, rich: next });
}
