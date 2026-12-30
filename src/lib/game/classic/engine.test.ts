import { skippingCountdowns } from '../skip-countdowns';
import { describe, expect, test } from 'bun:test';
import type { Question } from '../types';
import { ClassicEngine, createClassicSession, reportOf } from './engine';
import type { ClassicSettings } from './types';

const questions: Question[] = [
  { id: 'q1', prompt: '7 × 8?', choices: ['54', '56', '64'], correct: 1 },
  { id: 'q2', prompt: 'Closest planet?', choices: ['Venus', 'Mercury'], correct: 1 },
];

function setup(names: string[], settings: Partial<ClassicSettings> = {}) {
  let now = 1_000_000;
  let seed = 7;
  const clock = { now: () => now, random: () => ((seed = (seed * 16807) % 2147483647) / 2147483647) };
  const engine = skippingCountdowns(new ClassicEngine(createClassicSession({ code: '123456', title: 'Facts', questions, settings: { shuffleAnswers: false, ...settings }, clock }), clock));
  const ids = names.map((nickname) => {
    const joined = engine.join({ nickname });
    if (!joined.ok) throw new Error(joined.message);
    return joined.player.id;
  });
  const ok = (result: { ok: boolean; message?: string }) => expect(result).toEqual({ ok: true });
  return { engine, ids, ok, advance: (ms: number) => (now += ms) };
}

describe('Classic', () => {
  test('everyone answers each question; once all have answered the answer shows, then the next question, then the report', () => {
    const { engine, ids, ok } = setup(['Ana', 'Ben', 'Cy']);
    const [ana, ben, cy] = ids;
    ok(engine.start());
    expect(engine.session.phase).toBe('QUESTION');
    ok(engine.answer(ana, 1));
    ok(engine.answer(ana, 0)); // an answer can change until the answers lock
    ok(engine.answer(ana, 1));
    ok(engine.answer(ben, 0));
    expect(engine.session.phase).toBe('QUESTION');
    ok(engine.answer(cy, 1));
    expect(engine.session.phase).toBe('REVEAL');
    ok(engine.next());
    ok(engine.answer(ana, 1));
    ok(engine.answer(ben, 1));
    ok(engine.answer(cy, 0));
    ok(engine.next());
    expect(engine.session.phase).toBe('REPORT');
    expect(engine.report()).toEqual({
      questions: [
        { prompt: '7 × 8?', correct: 2, answered: 3, counts: [1, 2, 0] },
        { prompt: 'Closest planet?', correct: 2, answered: 3, counts: [1, 2] },
      ],
      students: [
        { nickname: 'Ana', correct: 2, answered: 2, points: 0 },
        { nickname: 'Ben', correct: 1, answered: 2, points: 0 },
        { nickname: 'Cy', correct: 1, answered: 2, points: 0 },
      ],
    });
  });

  test('when time runs out the answer shows, and students who didn’t answer simply have no answer', () => {
    const { engine, ids, ok, advance } = setup(['Ana', 'Ben']);
    ok(engine.start());
    ok(engine.answer(ids[0], 1));
    advance(19_999);
    expect(engine.tick()).toBe(false);
    advance(1);
    expect(engine.tick()).toBe(true);
    expect(engine.session.phase).toBe('REVEAL');
    expect(engine.answer(ids[1], 1).ok).toBe(false);
    expect(engine.report().students.find((s) => s.nickname === 'Ben')).toEqual({ nickname: 'Ben', correct: 0, answered: 0, points: 0 });
  });

  test('without scoring nobody earns points; with it, a right answer earns 500 to 1000, more for a quicker one', () => {
    const plain = setup(['Ana']);
    plain.ok(plain.engine.start());
    plain.ok(plain.engine.answer(plain.ids[0], 1));
    expect(plain.engine.player(plain.ids[0])!.points).toBe(0);

    const { engine, ids, ok, advance } = setup(['Ana', 'Ben', 'Cy'], { scoring: true });
    ok(engine.start());
    ok(engine.answer(ids[0], 1)); // at once
    advance(10_000);
    ok(engine.answer(ids[1], 1)); // halfway through 20 seconds
    ok(engine.answer(ids[2], 0)); // wrong
    expect(ids.map((id) => engine.player(id)!.points)).toEqual([1000, 750, 0]);
  });

  test('a student who drops out doesn’t hold the question open; one who joins late answers from the next question', () => {
    const { engine, ids, ok } = setup(['Ana', 'Ben']);
    ok(engine.start());
    engine.setConnected(ids[1], false);
    ok(engine.answer(ids[0], 1));
    expect(engine.session.phase).toBe('REVEAL');
    const late = engine.join({ nickname: 'Cy' });
    if (!late.ok) throw new Error(late.message);
    ok(engine.next());
    ok(engine.answer(ids[0], 1));
    expect(engine.session.phase).toBe('QUESTION'); // still waiting for Cy
    ok(engine.answer(late.player.id, 1));
    expect(engine.session.phase).toBe('REVEAL');
  });

  test('the teacher can lock the answers early, and change the rules at any time', () => {
    const { engine, ok } = setup(['Ana']);
    ok(engine.updateSettings({ timerSeconds: 30, scoring: true }));
    expect(engine.session.settings).toMatchObject({ timerSeconds: 30, scoring: true });
    ok(engine.start());
    ok(engine.updateSettings({ timerSeconds: 60, scoring: false }));
    expect(engine.session.settings).toMatchObject({ timerSeconds: 60, scoring: false });
    ok(engine.lock());
    expect(engine.session.phase).toBe('REVEAL');
  });

  test('the timer must be a whole number from 5 to 600 seconds', () => {
    const { engine } = setup(['Ana']);
    for (const timerSeconds of [4, 601, 12.5, NaN])
      expect(engine.updateSettings({ timerSeconds })).toEqual({ ok: false, message: 'Timer must be 5 to 600 seconds.' });
    expect(engine.session.settings.timerSeconds).toBe(20);
    expect(engine.updateSettings({ timerSeconds: 600 }).ok).toBe(true);
  });

  test('with No time limit a question stays open until everyone answers or the teacher locks it, and a right answer earns 1000', () => {
    const { engine, ids, ok, advance } = setup(['Ana', 'Ben', 'Cy'], { noTimeLimit: true, scoring: true });
    ok(engine.start());
    expect(engine.session.deadline).toBeNull();
    advance(3_600_000);
    expect(engine.tick()).toBe(false);
    expect(engine.extendTime(30).ok).toBe(false);
    ok(engine.answer(ids[0], 1));
    expect(engine.player(ids[0])!.points).toBe(0); // scored once the answers lock
    ok(engine.lock());
    expect(engine.player(ids[0])!.points).toBe(1000);
    expect(engine.session.phase).toBe('REVEAL');
  });

  test('a new timer starts with the next question, not the open one', () => {
    const { engine, ids, ok, advance } = setup(['Ana', 'Ben'], { scoring: true });
    ok(engine.start());
    const openedAt = engine.session.openedAt!;
    expect(engine.session.deadline).toBe(openedAt + 20_000);
    ok(engine.updateSettings({ timerSeconds: 90 }));
    expect(engine.session.deadline).toBe(openedAt + 20_000);
    advance(10_000);
    ok(engine.answer(ids[0], 1)); // halfway through this question's 20 seconds
    advance(10_000);
    expect(engine.tick()).toBe(true);
    expect(engine.player(ids[0])!.points).toBe(750);
    ok(engine.next());
    expect(engine.session.deadline).toBe(engine.session.openedAt! + 90_000);
  });

  test('shuffling reorders the questions when the game starts, and not after', () => {
    const many: Question[] = Array.from({ length: 8 }, (_, i) => ({ id: `q${i}`, prompt: `Q${i}?`, choices: ['a', 'b'], correct: 0 }));
    const ids = many.map((q) => q.id);
    const clock = { now: () => 1_000_000, random: () => 0.3 };
    const fresh = () => skippingCountdowns(new ClassicEngine(createClassicSession({ code: '123456', title: 'Facts', questions: many, clock, noDevices: true }), clock));

    const off = fresh();
    expect(off.updateSettings({ shuffleQuestions: true }).ok).toBe(true);
    expect(off.updateSettings({ shuffleQuestions: false }).ok).toBe(true);
    off.start();
    expect(off.session.questions.map((q) => q.id)).toEqual(ids);

    const on = fresh();
    expect(on.updateSettings({ shuffleQuestions: true }).ok).toBe(true);
    expect(on.session.questions.map((q) => q.id)).toEqual(ids); // not until it starts
    on.start();
    const order = on.session.questions.map((q) => q.id);
    expect(order).not.toEqual(ids);
    expect([...order].sort()).toEqual([...ids].sort());
    expect(on.updateSettings({ shuffleQuestions: false }).ok).toBe(true);
    expect(on.session.questions.map((q) => q.id)).toEqual(order);
  });
});

describe('Classic with no student devices', () => {
  test('starts with nobody joined, and only the teacher shows the answer', () => {
    let now = 1_000_000;
    const clock = { now: () => now, random: () => 0.5 };
    const engine = skippingCountdowns(new ClassicEngine(createClassicSession({ code: '123456', title: 'Facts', questions, noDevices: true, clock }), clock));
    expect(engine.start()).toEqual({ ok: true });
    now += 120_000;
    expect(engine.tick()).toBe(false);
    expect(engine.session.phase).toBe('QUESTION');
    expect(engine.lock()).toEqual({ ok: true });
    expect(engine.next()).toEqual({ ok: true });
    expect(engine.lock()).toEqual({ ok: true });
    expect(engine.next()).toEqual({ ok: true });
    expect(engine.session.phase).toBe('REPORT');
  });
});

describe('Classic answers', () => {
  test('with Shuffle the answers on, each question opens with its choices mixed up, and the answer, scoring and Report follow them', () => {
    const many: Question[] = Array.from({ length: 6 }, (_, i) => ({
      id: `m${i}`,
      prompt: `Question ${i}`,
      choices: ['right', 'wrong 1', 'wrong 2', 'wrong 3'],
      correct: 0,
    }));
    let seed = 3;
    const clock = { now: () => 1_000_000, random: () => ((seed = (seed * 16807) % 2147483647) / 2147483647) };
    const engine = skippingCountdowns(new ClassicEngine(
      createClassicSession({ code: '123456', title: 'Facts', questions: many, settings: { shuffleAnswers: true, scoring: true }, clock }),
      clock,
    ));
    const joined = engine.join({ nickname: 'Ana' });
    if (!joined.ok) throw new Error(joined.message);
    const ana = joined.player.id;
    expect(engine.start().ok).toBe(true);
    const shown: Question[] = [];
    for (let i = 0; i < many.length; i++) {
      if (i) expect(engine.next().ok).toBe(true);
      const q = engine.session.questions[engine.session.index];
      shown.push({ ...q, choices: [...q.choices] });
      expect(q.choices[q.correct]).toBe('right');
      expect(engine.answer(ana, q.correct).ok).toBe(true);
    }
    expect(new Set(shown.map((q) => q.correct)).size).toBeGreaterThan(1);
    expect(reportOf(engine.session).students[0]).toMatchObject({ correct: 6 });
    expect(engine.player(ana)!.points).toBe(6000);
  });

  test('Shuffle the answers is on unless the teacher turns it off', () => {
    expect(createClassicSession({ code: '123456', title: 'Facts', questions }).settings.shuffleAnswers).toBe(true);
    const { engine, ids, ok } = setup(['Ana']);
    ok(engine.start());
    expect(engine.session.questions[0].choices).toEqual(['54', '56', '64']);
    ok(engine.answer(ids[0], 1));
  });
});

describe('Classic clock', () => {
  test('the teacher can add time to an open question; the rule stays as it was', () => {
    const { engine, ok, advance } = setup(['Ana', 'Ben'], { timerSeconds: 20 });
    ok(engine.start());
    ok(engine.extendTime(30));
    advance(20_000);
    expect(engine.tick()).toBe(false);
    advance(30_000);
    expect(engine.tick()).toBe(true);
    expect(engine.session.settings.timerSeconds).toBe(20);
    expect(engine.extendTime(5).ok).toBe(false); // no question open now
  });
});
