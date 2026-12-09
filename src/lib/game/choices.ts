import type { Question } from './types';

/**
 * A copy of the question with its choices in a random order, the right answer
 * (and any rich choices) moved along with them. Every Game Mode deals
 * questions through this when "Shuffle the answers" is on, so students can't
 * learn where the right answer usually sits. The question itself is left as
 * the teacher wrote it.
 */
export function withShuffledChoices(question: Question, random: () => number): Question {
  const order = question.choices.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const rich = question.rich;
  return {
    ...question,
    choices: order.map((i) => question.choices[i]),
    correct: order.indexOf(question.correct),
    ...(rich ? { rich: { ...rich, choices: order.map((i) => rich.choices[i]) } } : {}),
  };
}
