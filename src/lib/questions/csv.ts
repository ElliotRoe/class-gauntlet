import { parseNumber, TYPED_MAX, type NumberAnswer } from '../game/answers';
import type { Question, QuestionBank } from '../game/types';
import { textWithMath } from '../rich/text-math';

/**
 * Question sets as spreadsheets: what Export writes, the template, and the
 * instructions for an AI chat. Reading files (these and every other format)
 * is in import.ts; Question Commons reads our spreadsheet's Multiple Choice
 * rows, and the Short Answer and Number Answer rows it can't are read here.
 *
 * A Short Answer or Number Answer row leaves A–D empty and writes its answer
 * in "answer" (not a letter): several Accepted Answers, or several numbers
 * any of which counts, are separated by "|". The answer is a Number Answer
 * when every part of it is a number (12, 0.5, 1/2, 1,200, −3/4, "12 cm"),
 * and a Short Answer otherwise. The "margin" column holds a Number Answer's
 * Margin: one for every number, or one per number separated by "|".
 */

function csvCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** A question's words for cells, its math written as `$…$` so it comes back as math. Pictures become Picture Notes. */
const cells = (q: Question) => ({
  prompt: q.rich ? textWithMath(q.rich.prompt) : q.prompt,
  choices: q.choices.map((plain, i) => (q.rich?.choices[i] ? textWithMath(q.rich.choices[i]) : plain)),
  explanation: q.rich?.explanation ? textWithMath(q.rich.explanation) : (q.explanation ?? ''),
});

/** A number as a spreadsheet cell: plain digits that read back exactly, "-0.5" not "−0.5". */
const writtenNumber = (value: number) => String(value);

/** A question's answer and Margin cells. */
function answerCells(q: Question): [answer: string, margin: string] {
  if (q.kind === 'short') return [(q.accepted ?? []).join(' | '), ''];
  if (q.kind === 'number') {
    const numbers = q.numbers ?? [];
    const margins = numbers.map((n) => (n.margin ? writtenNumber(Math.abs(n.margin)) : ''));
    const margin = margins.every((m) => m === margins[0]) ? (margins[0] ?? '') : margins.join(' | ');
    return [numbers.map((n) => writtenNumber(n.value)).join(' | '), margin];
  }
  return [String.fromCharCode(65 + q.correct), ''];
}

/**
 * One or more banks as a spreadsheet. Each bank's title rides along on every
 * row, so importing the file gives back the same banks.
 */
export function exportCsv(sets: QuestionBank | QuestionBank[]): string {
  const header = ['bank title', 'question', 'A', 'B', 'C', 'D', 'answer', 'margin', 'explanation', 'topics'];
  const lines = [sets].flat().flatMap((set) =>
    set.questions.map((q) => {
      const { prompt, choices, explanation } = cells(q);
      const [answer, margin] = answerCells(q);
      return [
        set.title,
        prompt,
        choices[0] ?? '',
        choices[1] ?? '',
        choices[2] ?? '',
        choices[3] ?? '',
        answer,
        margin,
        explanation,
        (q.topics ?? []).join(', '),
      ]
        .map(csvCell)
        .join(',');
    }),
  );
  return [header.join(','), ...lines].join('\n') + '\n';
}

export function csvFileName(title: string): string {
  return `${title.replace(/[^\w -]+/g, '').trim() || 'questions'}.csv`;
}

/** Saves text as a CSV file. The byte-order mark makes Excel read accents and symbols correctly. */
export function downloadCsv(name: string, text: string) {
  const url = URL.createObjectURL(new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

export const templateCsv = [
  'question,A,B,C,D,answer,margin,explanation,topics',
  'What is 7 × 8?,54,56,64,,B,,Seven eights are fifty-six.,multiplication',
  'Which planet is closest to the Sun?,Venus,Earth,Mercury,Mars,C,,Mercury orbits closest to the Sun.,"planets, solar system"',
  'A synonym for “happy” is…,joyful,angry,tired,,A,,,',
  'Who wrote the Declaration of Independence?,,,,,Thomas Jefferson | Jefferson,,,history',
  'About how many meters tall is the Eiffel Tower?,,,,,330,10,,',
].join('\n') + '\n';

/** For a teacher to paste into an AI chat with a worksheet or PDF, so the reply pastes straight into the importer. */
export const aiInstructions = `Turn the attached material into a question set for Class Gauntlet, a classroom review game.

Reply with only a CSV inside one code block, with this exact header row:
question,A,B,C,D,answer,margin,explanation,topics

Rules:
- One question per row. Keep each question short enough to read aloud.
- There are three kinds of question: Multiple Choice, Short Answer and Number Answer.
- Multiple Choice: give 2 to 4 answer choices in columns A–D. Leave D (or C and D) empty if there are fewer choices. No two choices in a row may be the same. "answer" is the letter (A, B, C or D) of the one correct choice. Exactly one choice must be correct.
- Short Answer (the student types a word or short phrase): leave A–D empty and write the answer in "answer", never a single letter. If other wordings should also count, separate them with | (such as Thomas Jefferson | Jefferson). Capitals, spacing and punctuation don't matter, so don't list those variations. Keep each answer to a few words a student could type.
- Number Answer (the answer is one number): leave A–D empty and write the number alone in "answer", such as 42, -3, 0.25, 3/4 or 1,200, with no words except a short unit if needed (12 cm). If being close enough counts, write how far off is still right in "margin" (such as 0.5). Otherwise leave "margin" empty. Leave "margin" empty for every other kind of question.
- "explanation" is optional: one short sentence on why the answer is right.
- "topics" names the concepts a question covers, separated by commas (such as "fractions, word problems"). Reuse the same few topics across questions on the same concept.
- Wrap any cell that contains a comma or a quotation mark in double quotes, and double any quotation marks inside it ("like ""this"""). Don't put line breaks inside cells.
- Write math as LaTeX between dollar signs, such as $\\frac{1}{2}$, $x^2$ or $\\sqrt{3}$, in questions and answer choices alike. Write money with the number right after the dollar sign ($5), never as LaTeX.
- If a question or an answer choice needs a picture (a graph, diagram, figure, map or photo), keep it and write a picture note where the picture goes: [picture: what it shows], such as [picture: parabola opening down with vertex at (2, 3)]. Don't skip the question and don't replace the picture with a description of the answer.
- Keep multiple-choice questions as written, with their answer choices. True/false questions are Multiple Choice: use True and False as choices A and B. Short-answer and fill-in-the-blank questions with one short right answer become Short Answer (for a fill in the blank, write the blank as _____ and the missing words as the answer); questions answered with one number become Number Answer. Skip questions that have no single short answer (essays, explanations, matching) instead of converting them.
- Don't number the questions and don't add any other columns or text.

Example:
question,A,B,C,D,answer,margin,explanation,topics
What is 7 × 8?,54,56,64,,B,,Seven eights are fifty-six.,multiplication
"Which is a mammal: shark, whale, or trout?",Shark,Whale,Trout,,B,,Whales breathe air and feed their young milk.,"animals, mammals"
What gas do plants take in from the air?,,,,,carbon dioxide | CO2,,Plants use carbon dioxide to make sugar.,plants
What is 3/4 written as a decimal?,,,,,0.75,,Three divided by four is 0.75.,fractions
"About how many kilometers is it from New York to Los Angeles?",,,,,3940,100,,geography
`;

// ---------------------------------------------------------------------------
// Reading our spreadsheet's Short Answer and Number Answer rows

/** A Short Answer or Number Answer row of our spreadsheet, as it was written. */
export type TypedRow = {
  /** The 1-based line the row starts on, as Question Commons counts it. */
  line: number;
  /** Its place among the file's questions, counting those left out, as Question Commons counts it. */
  number: number;
  /** The bank title cell, or '' when the file has none. */
  bank: string;
  prompt: string;
  explanation: string;
  topics: string[];
} & ({ kind: 'short'; accepted: string[] } | { kind: 'number'; numbers: NumberAnswer[] } | { kind: 'problem'; problem: string });

/** Rows of delimited text, split the way Question Commons splits them, each with the line it starts on. */
function delimitedRows(text: string, delimiter: string): { fields: string[]; line: number }[] {
  const rows: { fields: string[]; line: number }[] = [];
  let fields: string[] = [];
  let field = '';
  let quoted = false;
  let started = false;
  let line = 1;
  let rowLine = 1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else {
        if (c === '\n') line++;
        field += c;
      }
    } else if (c === '"' && !started) {
      quoted = started = true;
    } else if (c === delimiter) {
      fields.push(field);
      field = '';
      started = false;
    } else if (c === '\n') {
      fields.push(field);
      rows.push({ fields, line: rowLine });
      fields = [];
      field = '';
      started = false;
      rowLine = ++line;
    } else {
      field += c;
      started = true;
    }
  }
  if (field !== '' || fields.length) {
    fields.push(field);
    rows.push({ fields, line: rowLine });
  }
  return rows;
}

/** The delimiter that splits the most rows into the same number of cells, as Question Commons picks it. */
function sniffDelimiter(text: string): string {
  const sample = text.slice(0, 64 * 1024);
  let best = ',';
  let bestScore = -1;
  for (const delimiter of [',', '\t', ';']) {
    const rows = delimitedRows(sample, delimiter)
      .slice(0, 100)
      .filter((row) => row.fields.some((f) => f.trim()));
    if (!rows.length) continue;
    const split = rows.filter((row) => row.fields.length > 1);
    const counts = new Map<number, number>();
    for (const row of split) counts.set(row.fields.length, (counts.get(row.fields.length) ?? 0) + 1);
    const mode = Math.max(0, ...counts.values());
    const score = (split.length / rows.length) * (0.5 + 0.5 * (split.length ? mode / split.length : 0));
    if (score > bestScore + 1e-9) {
      best = delimiter;
      bestScore = score;
    }
  }
  return best;
}

const label = (value: string) =>
  value
    .replace(/\([^)]*\)/g, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** A cell that is a number, perhaps with a short unit after it ("12 cm", "50%"), and not words that start with one ("4th of July"). */
export function numberCell(text: string): number | null {
  if (!/^[^\p{L}]*?(\s+[\p{L}°µ][\p{L}²³/.]{0,5})?$/u.test(text.trim())) return null;
  return parseNumber(text);
}

const parts = (cell: string) =>
  cell
    .split('|')
    .map((part) => part.trim())
    .filter(Boolean);

/**
 * Our spreadsheet's Short Answer and Number Answer rows: those with a
 * header Question Commons knows as ours (question, A, B and answer columns),
 * no choices, and an answer that isn't a letter. Null when the text isn't
 * our spreadsheet. Every other row is left to Question Commons.
 */
export function readTypedRows(text: string, fileName: string): TypedRow[] | null {
  const clean = text.replace(/^\uFEFF/, '');
  if (!clean.trim()) return null;
  const rows = delimitedRows(clean, /\.(tsv|tab)$/i.test(fileName) ? '\t' : sniffDelimiter(clean));
  let header: Record<string, number> | null = null;
  let headerLine = 0;
  for (const row of rows.slice(0, 5)) {
    const labels = row.fields.map(label);
    const at = (name: string) => labels.indexOf(name);
    const found = {
      title: at('bank title') >= 0 ? at('bank title') : at('set title'),
      question: at('question'),
      a: at('a'),
      b: at('b'),
      c: at('c'),
      d: at('d'),
      answer: at('answer'),
      margin: at('margin'),
      explanation: at('explanation'),
      topics: at('topics'),
    };
    if (found.question >= 0 && found.a >= 0 && found.b >= 0 && found.answer >= 0) {
      header = found;
      headerLine = row.line;
      break;
    }
  }
  if (!header) return null;
  const h = header;
  const typed: TypedRow[] = [];
  let number = 0;
  for (const row of rows) {
    if (row.line <= headerLine || row.fields.every((f) => f.trim() === '')) continue;
    const cell = (index: number) => (index >= 0 ? (row.fields[index] ?? '').trim() : '');
    if (!cell(h.question)) continue;
    number++;
    const answer = cell(h.answer);
    if ([h.a, h.b, h.c, h.d].some((i) => cell(i)) || !answer || /^[a-d]$/i.test(answer)) continue;
    const base = {
      line: row.line,
      number,
      bank: cell(h.title),
      prompt: cell(h.question),
      explanation: cell(h.explanation),
      topics: cell(h.topics)
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    };
    const answers = parts(answer);
    const values = answers.map(numberCell);
    if (values.length && values.every((v) => v !== null)) {
      const margins = parts(cell(h.margin)).map((m) => parseNumber(m));
      if (margins.some((m) => m === null)) {
        typed.push({ ...base, kind: 'problem', problem: `its margin “${cell(h.margin)}” is not a number.` });
        continue;
      }
      const marginOf = (i: number) => Math.abs((margins.length === 1 ? margins[0] : margins[i]) ?? 0);
      typed.push({
        ...base,
        kind: 'number',
        numbers: values.map((value, i) => (marginOf(i) ? { value: value!, margin: marginOf(i) } : { value: value! })),
      });
    } else if (answers.some((a) => a.length > TYPED_MAX))
      typed.push({ ...base, kind: 'problem', problem: `its answer is longer than the ${TYPED_MAX} characters a student can type.` });
    else typed.push({ ...base, kind: 'short', accepted: answers });
  }
  return typed;
}
