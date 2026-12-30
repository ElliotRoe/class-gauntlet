import {
  plainText,
  QUESTION_FILE_EXTENSIONS,
  QuestionFileError,
  readQuestionFile,
  type Picture,
  type Question as BankQuestion,
  type QuestionType,
  type Reading,
} from '@teacherdotdev/question-commons';
import { parseNumber, TYPED_MAX } from '../game/answers';
import type { Question, QuestionBank } from '../game/types';
import { randomId } from '../game/engine';
import { fromPlain, hasContent, isPlain, picturesIn, renamePictures, type RichText } from '../rich/text';
import { mathFromText } from '../rich/text-math';
import { isBankFile, readBankFile } from './bank-file';
import { readTypedRows } from './csv';
import { acceptedFrom, cleanQuestion } from './edit';

/**
 * Question files are read by Question Commons, which knows the files
 * teachers' tools write: spreadsheets (ours, Kahoot's, Blooket's), Moodle,
 * Canvas, Blackboard, Respondus and more, as CSV, Excel, Word or text. Each
 * Question Bank it reads becomes a set. The game plays Multiple Choice with
 * one right answer and two to four choices, Short Answer (a short-answer
 * question with its suggested answer as the Accepted Answer, or a fill in the
 * blank with one blank and its accepted answers) and Number
 * Answer (a numeric question, any of its answers counting, each within its
 * tolerance as the Margin). Every other question is left out and the teacher
 * is told which and why. Formatting, math and pictures come along, and math
 * a spreadsheet writes as `$…$` becomes math. Our own spreadsheet's Short
 * Answer and Number Answer rows, which Question Commons doesn't read yet, are
 * read in csv.ts and put in among the rest.
 */

/** For the file picker: every file type a Format arrives as, and a Test Parrot package written as bare JSON. */
export const questionFileTypes = [...QUESTION_FILE_EXTENSIONS, '.json'].join(',');

/**
 * `errors` are the questions (or the file) that were left out. `pictures`
 * are the ones the sets show, under the file's own names for them, until
 * `keepPictures` stores them.
 */
export type ImportResult = { sets: QuestionBank[]; errors: string[]; formatLabel?: string; pictures: Record<string, Picture> };

const typeNames: Record<Exclude<QuestionType, 'multiple-choice' | 'multiple-answer' | 'short-answer' | 'numeric'>, string> = {
  'true-false': 'true/false',
  matching: 'matching',
  'fill-in-the-blank': 'fill in the blank',
  ordering: 'ordering',
};


/** Why a question can't be played, or null when it can. */
function unplayable(q: BankQuestion): string | null {
  if (q.type === 'multiple-answer') return 'it has more than one right answer, and Class Gauntlet plays Multiple Choice with only one.';
  if (q.type === 'short-answer') {
    const found = acceptedFrom(q.suggestedAnswer ? plainText(q.suggestedAnswer) : '');
    return 'problem' in found ? found.problem : null;
  }
  if (q.type === 'fill-in-the-blank') {
    // One blank to type into is a Short Answer, its accepted answers the Accepted Answers.
    const [blank] = q.blanks;
    if (q.blanks.length !== 1 || blank.dropdown)
      return `it is fill in the blank ${blank?.dropdown && q.blanks.length === 1 ? 'picked from a list' : `with ${q.blanks.length} blanks`}, and Class Gauntlet plays only Multiple Choice, Short Answer and Number Answer.`;
    if (blank.accepted.some((a) => a.trim().length > TYPED_MAX)) return `its answer is longer than the ${TYPED_MAX} characters a student can type.`;
    return null;
  }
  if (q.type === 'numeric') {
    const unread = q.answers.find((a) => parseNumber(a.value) === null || (a.tolerance?.trim() && parseNumber(a.tolerance) === null));
    return unread ? `its answer “${unread.value}${unread.tolerance ? ` ± ${unread.tolerance}` : ''}” is not a number Class Gauntlet can read.` : null;
  }
  if (q.type !== 'multiple-choice') return `it is ${typeNames[q.type]}, and Class Gauntlet plays only Multiple Choice, Short Answer and Number Answer.`;
  if (q.choices.length < 2 || q.choices.length > 4) return `it has ${q.choices.length} answer choices, and Class Gauntlet plays 2 to 4.`;
  if (q.choices.some((c) => !hasContent(c.content))) return 'an answer choice is blank.';
  const keys = q.choices.map((c) => (isPlain(c.content) ? plainText(c.content).trim() : JSON.stringify(c.content)));
  if (new Set(keys).size !== keys.length) return 'two answer choices are the same.';
  return null;
}

/** The answer fields of a playable question, by its Answer Kind. */
function answerOf(q: BankQuestion): Pick<Question, 'kind' | 'correct' | 'accepted' | 'numbers'> & { choices: RichText[] } {
  if (q.type === 'short-answer') {
    const found = acceptedFrom(plainText(q.suggestedAnswer ?? []));
    return { kind: 'short', choices: [], correct: -1, accepted: 'accepted' in found ? [found.accepted] : [] };
  }
  if (q.type === 'fill-in-the-blank') return { kind: 'short', choices: [], correct: -1, accepted: q.blanks[0].accepted };
  if (q.type === 'numeric') {
    const numbers = q.answers.map((a) => {
      const margin = a.tolerance?.trim() ? parseNumber(a.tolerance) : null;
      return { value: parseNumber(a.value)!, ...(margin ? { margin: Math.abs(margin) } : {}) };
    });
    return { kind: 'number', choices: [], correct: -1, numbers };
  }
  const choices = q.type === 'multiple-choice' ? q.choices : [];
  return { choices: choices.map((c) => mathFromText(c.content)), correct: choices.findIndex((c) => c.correct) };
}

/** The name Question Commons gives a bank from its file's name. */
const bankNameFromFile = (name: string) =>
  name.replace(/^.*[\\/]/, '').replace(/\.[^./]+$/, '').replace(/_+/g, ' ').trim() || 'Imported questions';

/** Text a file holds, or null for a zip, a PDF or bytes that aren't text, which our spreadsheet never is. */
function textOf(bytes: Uint8Array): string | null {
  if ((bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0x25 && bytes[1] === 0x50)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

export async function importQuestionFile(file: { name: string; bytes: Uint8Array }): Promise<ImportResult> {
  // Bank Files (and Test Parrot's own packages) are read here, not by Question Commons.
  if (isBankFile(file)) return readBankFile(file);
  const text = textOf(file.bytes);
  const typed = text === null ? null : readTypedRows(text, file.name);
  const ours = !!typed?.length;
  let reading: Reading;
  try {
    // A spreadsheet of mostly Short Answers is still ours, though Question Commons reads few of its rows.
    reading = await readQuestionFile(file, ours ? { format: 'class-gauntlet' } : {});
  } catch (reason) {
    if (!(reason instanceof QuestionFileError)) throw reason;
    const message =
      reason.code === 'not-recognized' ? `No questions were found in “${file.name}” in a format Class Gauntlet reads.` : reason.message;
    return { sets: [], errors: [message], pictures: {} };
  }
  const typedLines = new Set((typed ?? []).map((row) => row.line));
  // Question Commons leaves our typed rows out as Multiple Choice without choices; they're read below instead.
  const errors: { number: number; message: string }[] = reading.issues
    .filter((issue) => !(ours && issue.line !== undefined && typedLines.has(issue.line)))
    .map((issue) => ({ number: Number(/^Question (\d+)/.exec(issue.message)?.[1] ?? 0), message: issue.message }));
  /** Each bank's questions with their place in the file, so typed rows go back where they were. */
  const banks = new Map<string, { number: number; question: Question }[]>();
  const bankOf = (name: string) => banks.get(name) ?? (banks.set(name, []), banks.get(name)!);
  for (const bank of reading.banks) {
    const into = bankOf(bank.name);
    for (const q of bank.questions) {
      const { number, line } = q.provenance;
      const why = unplayable(q);
      if (why) {
        errors.push({ number, message: `Question ${number}${line ? ` (line ${line})` : ''}: ${why}` });
        continue;
      }
      const { choices, ...answer } = answerOf(q);
      into.push({
        number,
        question: cleanQuestion({
          id: randomId(),
          prompt: '',
          choices: [],
          ...answer,
          ...(q.topics?.length ? { topics: q.topics } : {}),
          rich: {
            prompt: mathFromText(q.stem),
            choices,
            ...(q.explanation ? { explanation: mathFromText(q.explanation) } : {}),
          },
        }),
      });
    }
  }
  for (const row of ours ? typed! : []) {
    if (row.kind === 'problem') {
      errors.push({ number: row.number, message: `Question ${row.number} (line ${row.line}): ${row.problem}` });
      continue;
    }
    bankOf(row.bank || reading.banks[0]?.name || bankNameFromFile(file.name)).push({
      number: row.number,
      question: cleanQuestion({
        id: randomId(),
        prompt: '',
        choices: [],
        correct: -1,
        ...(row.kind === 'short' ? { kind: 'short', accepted: row.accepted } : { kind: 'number', numbers: row.numbers }),
        ...(row.topics.length ? { topics: row.topics } : {}),
        rich: {
          prompt: mathFromText(fromPlain(row.prompt)),
          choices: [],
          ...(row.explanation ? { explanation: mathFromText(fromPlain(row.explanation)) } : {}),
        },
      }),
    });
  }
  const sets: QuestionBank[] = [];
  for (const [title, entries] of banks) {
    if (!entries.length) continue;
    sets.push({
      id: randomId(),
      title,
      questions: entries.sort((a, b) => a.number - b.number).map((entry) => entry.question),
      updatedAt: Date.now(),
    });
  }
  const shown = picturesIn(sets);
  const pictures = Object.fromEntries(Object.entries(reading.pictures).filter(([key]) => shown.has(key)));
  return {
    sets,
    errors: errors.sort((a, b) => a.number - b.number).map((e) => e.message),
    formatLabel: reading.banks[0]?.provenance.formatLabel ?? (ours ? 'Class Gauntlet spreadsheet' : undefined),
    pictures,
  };
}

/** Stores the pictures the sets show (`save` resolves to where each was kept) and points the sets at them. */
export async function keepPictures(
  sets: QuestionBank[],
  pictures: Record<string, Picture>,
  save: (picture: Blob) => Promise<string>,
): Promise<QuestionBank[]> {
  const kept = new Map<string, string>();
  for (const [key, picture] of Object.entries(pictures))
    kept.set(key, await save(new Blob([picture.bytes as Uint8Array<ArrayBuffer>], { type: picture.mimeType })));
  if (!kept.size) return sets;
  const rename = (rich: RichText) => renamePictures(rich, (asset) => kept.get(asset));
  return sets.map((set) => ({
    ...set,
    questions: set.questions.map((q) =>
      q.rich
        ? { ...q, rich: { prompt: rename(q.rich.prompt), choices: q.rich.choices.map(rename), ...(q.rich.explanation ? { explanation: rename(q.rich.explanation) } : {}) } }
        : q,
    ),
  }));
}

/** Cells pasted from a spreadsheet, or an AI chat's reply, read as a file of their own. */
export function importPasted(text: string): Promise<ImportResult> {
  return importQuestionFile({ name: 'Pasted questions.txt', bytes: new TextEncoder().encode(text) });
}
