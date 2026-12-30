import { expect, test } from 'bun:test';
import { aiInstructions, exportCsv, templateCsv } from './csv';
import { needsPicture } from './edit';
import { importPasted, importQuestionFile, keepPictures } from './import';

const file = (name: string, text: string) => ({ name, bytes: new TextEncoder().encode(text) });

test('imports the simple template, named after the file, and round-trips through export', async () => {
  const { sets, errors, formatLabel } = await importQuestionFile(file('Mine.csv', templateCsv));
  expect(errors).toEqual([]);
  expect(formatLabel).toBe('Class Gauntlet spreadsheet');
  expect(sets.map((s) => s.title)).toEqual(['Mine']);
  expect(sets[0].questions.map((q) => [q.choices.length, q.correct])).toEqual([[3, 1], [4, 2], [3, 0], [0, -1], [0, -1]]);
  expect(sets[0].questions.slice(3).map((q) => [q.kind, q.accepted ?? q.numbers])).toEqual([
    ['short', ['Thomas Jefferson', 'Jefferson']],
    ['number', [{ value: 330, margin: 10 }]],
  ]);
  expect(sets[0].questions[0].explanation).toBe('Seven eights are fifty-six.');
  const again = await importQuestionFile(file('Mine.csv', exportCsv(sets[0])));
  expect(again.sets[0].questions.map((q) => q.prompt)).toEqual(sets[0].questions.map((q) => q.prompt));
});

test('imports the original format, one bank per set title (its subject and grade are left behind)', async () => {
  const csv = [
    'set title,subject,grade,question,choices,correct,explanation',
    'Integers,Math,7,What is 9 minus 15?,"[""6"",""-6"",""-24""]",1,Because.',
    'Ratios,Math,7,Which ratio is equivalent to 4 to 6?,"[""2 to 3"",""3 to 2"",""8 to 10""]",0,',
  ].join('\n');
  const { sets, errors } = await importQuestionFile(file('old.csv', csv));
  expect(errors).toEqual([]);
  expect(sets.map((s) => s.title)).toEqual(['Integers', 'Ratios']);
  expect(sets[0]).not.toHaveProperty('subject');
  expect(sets[0].questions[0].correct).toBe(1);
});

test('a tab-separated paste, with the answer given as text, skips a row whose choices repeat', async () => {
  const tsv = 'Question\tA\tB\tC\tAnswer\nCapital of France?\tParis\tRome\tOslo\tparis\nBad row\tx\tx\t\tA\n';
  const { sets, errors } = await importPasted(tsv);
  expect(sets.map((s) => s.title)).toEqual(['Pasted questions']);
  expect(sets[0].questions.map((q) => [q.prompt, q.correct])).toEqual([['Capital of France?', 0]]);
  expect(errors).toEqual(['Question 2 (line 3): two answer choices are the same.']);
});

test('answers that differ only by capital letters aren’t the same', async () => {
  const { sets, errors } = await importPasted('Question\tA\tB\tAnswer\nWhich is the nationality?\tPolish\tpolish\tA\n');
  expect(errors).toEqual([]);
  expect(sets[0].questions[0].choices).toEqual(['Polish', 'polish']);
});

test('exporting several banks keeps each bank’s title on re-import, under a bank title column', async () => {
  const [first] = (await importQuestionFile(file('Facts.csv', templateCsv))).sets;
  const second = { ...first, id: 'b', title: 'Second, with comma' };
  const csv = exportCsv([first, second]);
  expect(csv.split('\n')[0]).toBe('bank title,question,A,B,C,D,answer,margin,explanation,topics');
  const { sets, errors } = await importQuestionFile(file('backup.csv', csv));
  expect(errors).toEqual([]);
  expect(sets.map((s) => [s.title, s.questions.length])).toEqual([
    ['Facts', 5],
    ['Second, with comma', 5],
  ]);
  expect(sets[1].questions.map((q) => [q.choices, q.correct, q.explanation])).toEqual(
    first.questions.map((q) => [q.choices, q.correct, q.explanation]),
  );
});

test('imports Blooket’s spreadsheet template, leaving out a question with two right answers', async () => {
  const csv = [
    '"Blooket\nImport Template",,,,,,,',
    'Question #,Question Text,Answer 1,Answer 2,"Answer 3\n(Optional)","Answer 4\n(Optional)","Time Limit (sec)\n(Max: 300 seconds)","Correct Answer(s)\n(Only include Answer #)"',
    '1,What is 2 + 2?,3,4,5,,20,2',
    '2,Pick a prime,4,6,7,9,20,"3,4"',
    '3,,,,,,20,',
  ].join('\n');
  const { sets, errors, formatLabel } = await importQuestionFile(file('Blooket set.csv', csv));
  expect(formatLabel).toBe('Blooket spreadsheet');
  expect(sets[0].title).toBe('Blooket set');
  expect(sets[0].questions.map((q) => [q.prompt, q.choices, q.correct])).toEqual([['What is 2 + 2?', ['3', '4', '5'], 1]]);
  expect(errors).toEqual(['Question 2 (line 9): it has more than one right answer, and Class Gauntlet plays Multiple Choice with only one.']);
});

test('reads other formats, keeping the questions it plays and saying what was left out', async () => {
  const gift =
    '::Q1:: Is the sky blue? {T}\n\n::Q2:: 2+2? {=4 ~3 ~5}\n\n::Q3:: Name a color {=red =blue}\n';
  const { sets, errors, formatLabel } = await importQuestionFile(file('quiz.gift', gift));
  expect(formatLabel).toBe('Moodle GIFT');
  expect(sets.map((s) => [s.title, s.questions.map((q) => [q.prompt, q.choices, q.correct])])).toEqual([
    ['quiz', [['2+2?', ['4', '3', '5'], 0], ['Name a color', [], -1]]],
  ]);
  // A one-blank fill in the blank is a Short Answer.
  expect(sets[0].questions[1]).toMatchObject({ kind: 'short', accepted: ['red', 'blue'] });
  expect(errors).toEqual([
    'Question 1 (line 1): it is true/false, and Class Gauntlet plays only Multiple Choice, Short Answer and Number Answer.',
  ]);
});

test('a numeric question is a Number Answer: any of its answers counts, each within its tolerance as the Margin', async () => {
  const gift = 'When was Grant born? {#=1822:0 =1823:0.5}\n\nWhat is pi to two places? {#3.14:0.005}\n';
  const { sets, errors } = await importQuestionFile(file('numbers.gift', gift));
  expect(errors).toEqual([]);
  expect(sets[0].questions.map((q) => [q.kind, q.choices, q.correct, q.numbers])).toEqual([
    ['number', [], -1, [{ value: 1822 }, { value: 1823, margin: 0.5 }]],
    ['number', [], -1, [{ value: 3.14, margin: 0.005 }]],
  ]);
});

test('a short-answer question is a Short Answer with its suggested answer, and is left out without one', async () => {
  const tsv = 'SR\tWhat is the capital of France?\tParis\nESS\tExplain photosynthesis.\nNUM\tHow many legs has a spider?\t8\n';
  const { sets, errors, formatLabel } = await importPasted(tsv);
  expect(formatLabel).toBe('Blackboard upload file (tab-delimited)');
  expect(sets[0].questions.map((q) => [q.prompt, q.kind, q.accepted ?? q.numbers])).toEqual([
    ['What is the capital of France?', 'short', ['Paris']],
    ['How many legs has a spider?', 'number', [{ value: 8 }]],
  ]);
  expect(errors).toEqual(['Question 2 (line 2): it is a short answer question with no answer given, so a typed answer has nothing to match.']);
});

test('our spreadsheet’s rows with no choices are Short Answers, or Number Answers when the answer is a number', async () => {
  const csv = [
    'bank title,question,A,B,C,D,answer,margin,explanation,topics',
    'Mixed,Capital of France?,Paris,Rome,,,A,,,',
    'Mixed,Who painted the Mona Lisa?,,,,,Leonardo da Vinci | da Vinci|Leonardo,,"Painted around 1503.",art',
    'Mixed,How many people live in the town?,,,,,"1,200",50,,',
    'Mixed,What is −3 ÷ 4?,,,,,-3/4,,,',
    'Mixed,What is half of 1?,,,,,0.5 | 1/2,,,',
    'Mixed,How long is the pencil?,,,,,12 cm,0.5,,',
    'Mixed,When is Independence Day?,,,,,4th of July | July 4,,,',
    'Mixed,Room temperature?,,,,,20 | 22,1 | 2,,',
    'Other,Bad margin?,,,,,12,a lot,,',
    'Other,No answer?,,,,,,,,',
    'Other,Not a choice?,,,,,B,,,',
  ].join('\n');
  const { sets, errors, formatLabel } = await importQuestionFile(file('mixed.csv', csv));
  expect(formatLabel).toBe('Class Gauntlet spreadsheet');
  expect(sets.map((s) => s.title)).toEqual(['Mixed']);
  expect(sets[0].questions.map((q) => [q.kind ?? 'choice', q.choices.length, q.correct, q.accepted ?? q.numbers ?? null])).toEqual([
    ['choice', 2, 0, null],
    ['short', 0, -1, ['Leonardo da Vinci', 'da Vinci', 'Leonardo']],
    ['number', 0, -1, [{ value: 1200, margin: 50 }]],
    ['number', 0, -1, [{ value: -0.75 }]],
    ['number', 0, -1, [{ value: 0.5 }]],
    ['number', 0, -1, [{ value: 12, margin: 0.5 }]],
    ['short', 0, -1, ['4th of July', 'July 4']],
    ['number', 0, -1, [{ value: 20, margin: 1 }, { value: 22, margin: 2 }]],
  ]);
  expect(sets[0].questions[1]).toMatchObject({ explanation: 'Painted around 1503.', topics: ['art'] });
  expect(errors).toEqual([
    'Question 9 (line 10): its margin “a lot” is not a number.',
    expect.stringMatching(/^Question 10 \(line 11\): /),
    expect.stringMatching(/^Question 11 \(line 12\): /),
  ]);
  // Export writes them back the same way.
  const again = await importQuestionFile(file('mixed.csv', exportCsv(sets[0])));
  expect(again.errors).toEqual([]);
  expect(again.sets[0].questions.map(({ id: _, ...q }) => q)).toEqual(sets[0].questions.map(({ id: _, ...q }) => q));
  expect(exportCsv(sets[0]).split('\n')[3]).toBe('Mixed,How many people live in the town?,,,,,1200,50,,');
});

test('a spreadsheet of only Short Answers is still read as ours', async () => {
  const { sets, errors } = await importPasted('question\tA\tB\tanswer\nCapital of Peru?\t\t\tLima\n');
  expect(errors).toEqual([]);
  expect(sets).toMatchObject([{ title: 'Pasted questions', questions: [{ prompt: 'Capital of Peru?', kind: 'short', accepted: ['Lima'] }] }]);
});

test('keeps a question’s picture and formatting, and leaves out one with more than four choices', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<quiz>
  <question type="multichoice">
    <name><text>Square</text></name>
    <questiontext format="moodle_auto_format"><text>What colour is this square?</text></questiontext>
    <image>squares/red.png</image>
    <image_base64>iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==</image_base64>
    <single>true</single>
    <answer fraction="100"><text>Red</text></answer>
    <answer fraction="0"><text>Blue</text></answer>
  </question>
  <question type="multichoice">
    <name><text>Five</text></name>
    <questiontext format="html"><text>Pick a vowel</text></questiontext>
    <single>true</single>
    <answer fraction="100"><text>A</text></answer>
    <answer fraction="0"><text>B</text></answer>
    <answer fraction="0"><text>C</text></answer>
    <answer fraction="0"><text>D</text></answer>
    <answer fraction="0"><text>F</text></answer>
  </question>
  <question type="multichoice">
    <name><text>Plain</text></name>
    <questiontext format="html"><text><![CDATA[<p>Which is <b>largest</b>?</p>]]></text></questiontext>
    <single>true</single>
    <answer fraction="100"><text>10</text></answer>
    <answer fraction="0"><text>2</text></answer>
  </question>
</quiz>`;
  const { sets, errors, pictures } = await importQuestionFile(file('moodle.xml', xml));
  expect(sets[0].questions.map((q) => [q.prompt, q.choices])).toEqual([
    ['What colour is this square?\n[picture]', ['Red', 'Blue']],
    ['Which is largest?', ['10', '2']],
  ]);
  expect(errors).toEqual(['Question 2 (line 12): it has 5 answer choices, and Class Gauntlet plays 2 to 4.']);
  const [square, largest] = sets[0].questions;
  expect(largest.rich?.prompt).toEqual([
    { type: 'paragraph', content: [{ type: 'text', text: 'Which is ' }, { type: 'text', text: 'largest', marks: [{ type: 'strong' }] }, { type: 'text', text: '?' }] },
  ]);
  const [key] = Object.keys(pictures);
  expect(pictures[key].mimeType).toBe('image/png');
  expect(JSON.stringify(square.rich?.prompt)).toContain(key);

  const saved: Blob[] = [];
  const kept = await keepPictures(sets, pictures, async (blob) => (saved.push(blob), 'hash1'));
  expect(saved[0].type).toBe('image/png');
  expect(JSON.stringify(kept[0].questions[0].rich?.prompt)).toContain('"asset":"hash1"');
  expect(kept[0].questions[1]).toEqual(largest);
});

test('a file that isn’t questions says so', async () => {
  const { sets, errors } = await importQuestionFile(file('notes.txt', 'Remember to bring a pencil.\n'));
  expect(sets).toEqual([]);
  expect(errors).toEqual(['No questions were found in “notes.txt” in a format Class Gauntlet reads.']);
});

test('the AI instructions’ example pastes in cleanly', async () => {
  const example = aiInstructions.slice(aiInstructions.indexOf('Example:\n') + 9);
  const { sets, errors } = await importPasted(example);
  expect(errors).toEqual([]);
  expect(sets[0].questions.map((q) => q.correct)).toEqual([1, 1, -1, -1, -1]);
  expect(sets[0].questions.slice(2).map((q) => [q.kind, q.accepted ?? q.numbers])).toEqual([
    ['short', ['carbon dioxide', 'CO2']],
    ['number', [{ value: 0.75 }]],
    ['number', [{ value: 3940, margin: 100 }]],
  ]);
});

test('a Google Forms printout says why its questions can’t come in: it never shows the answer key', async () => {
  const bytes = new Uint8Array(await Bun.file(new URL('./fixtures/Grade 6 Math Check-in.pdf', import.meta.url)).arrayBuffer());
  const { sets, errors } = await importQuestionFile({ name: 'Grade 6 Math Check-in.pdf', bytes });
  expect(sets).toEqual([]);
  expect(errors).toHaveLength(10);
  expect(errors[0]).toContain('Google Forms printouts don’t show which answer is right');
});

test('topics survive export and re-import, and other formats’ topics come through', async () => {
  const [set] = (await importQuestionFile(file('Facts.csv', templateCsv))).sets;
  set.questions[0].topics = ['multiplication', 'times tables'];
  set.questions[1].topics = ['World War II'];
  const again = await importQuestionFile(file('Facts.csv', exportCsv(set)));
  expect(again.sets[0].questions.map((q) => q.topics)).toEqual([
    ['multiplication', 'times tables'],
    ['World War II'],
    undefined,
    ['history'],
    undefined,
  ]);

  const gift =
    '$CATEGORY: $course$/Social Studies/Geography\n\nCapital of France? {=Paris ~Rome ~Oslo}\n';
  const moodle = await importQuestionFile(file('quiz.gift', gift));
  expect(moodle.sets.flatMap((s) => s.questions.map((q) => q.topics))).toEqual([['Geography']]);
});

test('math a spreadsheet writes as $…$ becomes math, in questions and answers, and survives export', async () => {
  const csv = ['question,A,B,answer', 'What is $\\frac{1}{2}$ of 8?,$4$,$2^3$,A', 'Which costs more: $5 or $10?,$5,$10,B'].join('\n');
  const { sets, errors } = await importPasted(csv);
  expect(errors).toEqual([]);
  const [half, money] = sets[0].questions;
  expect(half.rich?.prompt[0].content?.[1]).toEqual({ type: 'inline-math', source: '\\frac{1}{2}' });
  expect(half.rich?.choices[1]).toEqual([{ type: 'paragraph', content: [{ type: 'inline-math', source: '2^3' }] }]);
  expect(money.rich).toBeUndefined();
  expect(money.prompt).toBe('Which costs more: $5 or $10?');
  const again = await importPasted(exportCsv(sets[0]));
  expect(again.sets[0].questions.map((q) => q.rich)).toEqual(sets[0].questions.map((q) => q.rich));
});

test('a picture note from an AI chat marks the question as needing a Picture', async () => {
  const { sets } = await importPasted('question,A,B,answer\nWhich graph opens down? [picture: two parabolas],Left,Right,A\nWhat is 2 + 2?,4,5,A\n');
  expect(sets[0].questions.map(needsPicture)).toEqual([true, false]);
});
