import { describe, expect, test } from 'bun:test';
import { matchKey } from './answers';
import { COUNTDOWN_MS, createSession, Engine } from './engine';
import { buildView } from './views';
import { ClassicEngine, createClassicSession } from './classic/engine';
import { buildClassicView } from './classic/views';
import { createPerilSession, PerilEngine } from './peril/engine';
import { buildPerilView } from './peril/views';
import { CastlesEngine, createCastlesSession } from './castles/engine';
import { buildCastlesView } from './castles/views';
import { TYPED_VOTE_MS } from './castles/types';
import { skippingCountdowns } from './skip-countdowns';
import type { Question } from './types';

/** The Answer Kinds played in every Game Mode, and the Countdown before each question. */

const shortQ: Question = { id: 'short', prompt: 'Who was the 16th president?', kind: 'short', choices: [], correct: -1, accepted: ['Abraham Lincoln', 'Lincoln'] };
const numberQ: Question = { id: 'num', prompt: 'Half of one?', kind: 'number', choices: [], correct: -1, numbers: [{ value: 0.5 }] };
const marginQ: Question = { id: 'pi', prompt: 'Pi to one place?', kind: 'number', choices: [], correct: -1, numbers: [{ value: 3.14, margin: 0.05 }] };
const mcQ: Question = { id: 'mc', prompt: '7 × 8?', choices: ['54', '56', '64'], correct: 1 };

function makeClock() {
  let now = 1_000_000;
  let seed = 3;
  return {
    clock: { now: () => now, random: () => ((seed = (seed * 16807) % 2147483647) / 2147483647) },
    advance: (ms: number) => (now += ms),
  };
}

const ok = (result: { ok: boolean; message?: string }) => expect(result).toEqual({ ok: true });

describe('the Countdown', () => {
  test('Classic: the question stays hidden for three seconds, nobody can answer, and its clock starts at zero', () => {
    const { clock, advance } = makeClock();
    const engine = new ClassicEngine(createClassicSession({ code: '1', title: 'T', questions: [mcQ, mcQ], settings: { shuffleAnswers: false }, clock }), clock);
    const ana = (engine.join({ nickname: 'Ana' }) as { player: { id: string } }).player.id;
    engine.join({ nickname: 'Ben' });
    ok(engine.start());
    const start = clock.now();
    expect(engine.counting).toBe(true);
    expect(engine.session.deadline).toBe(start + COUNTDOWN_MS + 20_000);
    const view = buildClassicView(engine.session, { now: start + 1000, viewerId: ana });
    expect(view.countdownMs).toBe(2000);
    expect(view.question).toBeNull();
    expect(view.me!.canAnswer).toBe(false);
    expect(engine.answer(ana, 1).ok).toBe(false);
    advance(COUNTDOWN_MS);
    expect(engine.tick()).toBe(true);
    expect(engine.counting).toBe(false);
    expect(buildClassicView(engine.session, { now: clock.now() }).question?.prompt).toBe('7 × 8?');
    ok(engine.answer(ana, 1));
  });

  test('Classic: Next skips the Countdown, and the question gets its whole clock', () => {
    const { clock, advance } = makeClock();
    const engine = new ClassicEngine(createClassicSession({ code: '1', title: 'T', questions: [mcQ], clock }), clock);
    engine.join({ nickname: 'Ana' });
    ok(engine.start());
    advance(1000);
    ok(engine.next());
    expect(engine.counting).toBe(false);
    expect(engine.session.deadline).toBe(clock.now() + 20_000);
  });

  test('Champion: the class sees the question after the Countdown; with no student devices, after the teacher shows it', () => {
    const { clock, advance } = makeClock();
    const engine = new Engine(createSession({ code: '1', setTitle: 'T', questions: [mcQ, mcQ], settings: { shuffleAnswers: false }, clock }), clock);
    const ids = ['Ana', 'Ben', 'Cy'].map((n) => (engine.join({ nickname: n }) as { player: { id: string } }).player.id);
    ok(engine.startGame(ids[0]));
    ok(engine.openQuestion());
    const attempt = engine.session.game!.active!;
    expect(buildView(engine.session, { now: clock.now(), pauseReason: null, viewerId: ids[1] }).question?.prompt).toBeNull();
    expect(engine.answer(ids[1], attempt.id, 1).ok).toBe(false);
    advance(COUNTDOWN_MS);
    expect(engine.tick()).toBe(true);
    expect(buildView(engine.session, { now: clock.now(), pauseReason: null, viewerId: ids[1] }).question?.prompt).toBe('7 × 8?');
    ok(engine.answer(ids[1], attempt.id, 1));

    const local = new Engine(createSession({ code: '2', setTitle: 'T', questions: [mcQ], noDevices: true, clock }), clock);
    ok(local.startNamedRound('Dee'));
    ok(local.openQuestion());
    expect(local.counting).toBe(false);
    ok(local.showToClass());
    expect(local.counting).toBe(true);
    expect(buildView(local.session, { now: clock.now(), pauseReason: null }).question?.prompt).toBeNull();
    ok(local.next());
    expect(buildView(local.session, { now: clock.now(), pauseReason: null }).question?.prompt).toBe('7 × 8?');
  });

  test('Castles: each turn opens behind a Countdown; a Steal doesn’t', () => {
    const { clock, advance } = makeClock();
    const engine = new CastlesEngine(createCastlesSession({ code: '1', title: 'T', questions: [mcQ], teamNames: ['Red', 'Blue'], settings: { shuffleAnswers: false }, clock }), clock);
    const a = (engine.join({ nickname: 'Ana' }) as { player: { id: string } }).player.id;
    const b = (engine.join({ nickname: 'Ben' }) as { player: { id: string } }).player.id;
    ok(engine.start());
    ok(engine.next()); // past the building
    expect(engine.counting).toBe(true);
    expect(buildCastlesView(engine.session, { now: clock.now() }).open?.prompt).toBe('');
    const turn = engine.session.open!.answeringTeamId;
    const [first, second] = engine.player(a)!.teamId === turn ? [a, b] : [b, a];
    expect(engine.answer(first, 0).ok).toBe(false);
    advance(COUNTDOWN_MS);
    engine.tick();
    ok(engine.answer(first, 0)); // wrong: the Steal
    expect(engine.session.open!.steal).toBe(true);
    expect(engine.counting).toBe(false);
    ok(engine.answer(second, 1));
  });
});

describe('Classic', () => {
  function classic(questions: Question[], names = ['Ana', 'Ben', 'Cy'], noDevices = false) {
    const { clock, advance } = makeClock();
    const engine = skippingCountdowns(new ClassicEngine(createClassicSession({ code: '1', title: 'T', questions, settings: { scoring: true }, clock, noDevices }), clock));
    const ids = noDevices ? [] : names.map((n) => (engine.join({ nickname: n }) as { player: { id: string } }).player.id);
    return { engine, ids, advance, clock };
  }

  test('a typed answer can change until the answers lock; a number must be a number', () => {
    const { engine, ids } = classic([numberQ], ['Ana', 'Ben']);
    ok(engine.start());
    expect(engine.answer(ids[0], -1, 'half')).toEqual({ ok: false, message: 'That isn’t a number.' });
    expect(engine.answer(ids[0], -1, '   ')).toEqual({ ok: false, message: 'Type an answer.' });
    ok(engine.answer(ids[0], -1, '3'));
    ok(engine.answer(ids[0], -1, '1/2'));
    expect(engine.session.answers[0]).toHaveLength(1);
    ok(engine.answer(ids[1], -1, '.5'));
    expect(engine.session.phase).toBe('REVEAL'); // a Number Answer never waits for the teacher
    expect(engine.report().questions[0].correct).toBe(2);
  });

  test('Short Answers that missed wait for the teacher, who accepts some; phones only see that answers are being checked', () => {
    const { engine, ids } = classic([shortQ]);
    const [ana, ben, cy] = ids;
    ok(engine.start());
    ok(engine.answer(ana, -1, 'lincoln'));
    ok(engine.answer(ben, -1, 'Abe Lincon'));
    ok(engine.answer(cy, -1, 'abe lincon!'));
    expect(engine.session.phase).toBe('CHECKING');
    const teacher = buildClassicView(engine.session, { now: 0 });
    expect(teacher.checking?.misses.map((m) => [m.text, m.count])).toEqual([['Abe Lincon', 2]]);
    const phone = buildClassicView(engine.session, { now: 0, viewerId: ben });
    expect(phone.checking).toBeNull();
    expect(phone.me!.right).toBeNull();
    expect(engine.player(ana)!.points).toBe(0);
    ok(engine.review([matchKey('abe lincon')]));
    expect(engine.session.phase).toBe('REVEAL');
    expect(buildClassicView(engine.session, { now: 0, viewerId: ben }).me!.right).toBe(true);
    expect(engine.player(ben)!.points).toBeGreaterThan(0);
    const report = engine.report().questions[0];
    expect(report.correct).toBe(3);
    expect(report.answer).toBe('Abraham Lincoln (or Lincoln)');
    expect(report.typed).toEqual([
      { text: 'Abe Lincon', count: 2, right: true, accepted: true },
      { text: 'lincoln', count: 1, right: true, accepted: false },
    ]);
  });

  test('no pause when every typed answer matched; a rejected miss stays wrong', () => {
    const { engine, ids } = classic([shortQ, shortQ], ['Ana', 'Ben']);
    ok(engine.start());
    ok(engine.answer(ids[0], -1, 'Lincoln'));
    ok(engine.answer(ids[1], -1, 'ABRAHAM LINCOLN'));
    expect(engine.session.phase).toBe('REVEAL');
    ok(engine.next());
    ok(engine.answer(ids[0], -1, 'Grant'));
    ok(engine.lock());
    expect(engine.session.phase).toBe('CHECKING');
    expect(engine.next().ok).toBe(false);
    ok(engine.review([]));
    expect(engine.report().questions[1].typed).toEqual([{ text: 'Grant', count: 1, right: false, accepted: false }]);
  });

  test('with no student devices the reveal shows the right answer in words', () => {
    const { engine } = classic([marginQ], [], true);
    ok(engine.start());
    ok(engine.lock());
    expect(engine.session.phase).toBe('REVEAL');
    expect(buildClassicView(engine.session, { now: 0 }).question?.answerText).toBe('3.14 (± 0.05)');
  });
});

describe('Champion', () => {
  function champion(questions: Question[], noDevices = false) {
    const { clock } = makeClock();
    const engine = skippingCountdowns(new Engine(createSession({ code: '1', setTitle: 'T', questions, noDevices, clock }), clock));
    const ids = noDevices ? [] : ['One', 'Ana', 'Ben', 'Cy'].map((n) => (engine.join({ nickname: n }) as { player: { id: string } }).player.id);
    return { engine, ids };
  }

  test('each classmate types; misses (the Champion’s too) wait for the teacher before the reveal; accepted ones count', () => {
    const { engine, ids } = champion([shortQ, shortQ]);
    const [one, ana, ben, cy] = ids;
    ok(engine.startGame(one));
    ok(engine.openQuestion());
    const attempt = engine.session.game!.active!.id;
    ok(engine.answer(ana, attempt, -1, 'Lincoln'));
    ok(engine.answer(ben, attempt, -1, 'Abe Lincon'));
    ok(engine.answer(cy, attempt, -1, 'Grant'));
    ok(engine.showToOne());
    ok(engine.oneAnswer(one, attempt, -1, 'abe lincon'));
    ok(engine.reveal());
    expect(engine.session.phase).toBe('ONE_LOCKED');
    const teacher = buildView(engine.session, { now: 0, pauseReason: null });
    expect(teacher.question?.checking).toBe(true);
    expect(teacher.question?.misses?.map((m) => [m.text, m.count])).toEqual([
      ['Abe Lincon', 2],
      ['Grant', 1],
    ]);
    expect(buildView(engine.session, { now: 0, pauseReason: null, viewerId: ana }).question?.misses).toBeNull();
    expect(engine.reveal().ok).toBe(false);
    ok(engine.review([matchKey('Abe Lincon')]));
    expect(engine.session.phase).toBe('REVEAL');
    const reveal = engine.session.game!.reveal!;
    expect(reveal.oneCorrect).toBe(true);
    expect(reveal.demoted).toEqual([cy]); // only Grant missed
    expect(reveal.answerText).toBe('Abraham Lincoln (or Lincoln)');
    expect(engine.session.game!.classStreak).toBe(1);
  });

  test('no pause when everything matched; Number Answers are checked by value', () => {
    const { engine, ids } = champion([numberQ, numberQ]);
    const [one, ana, ben, cy] = ids;
    ok(engine.startGame(one));
    ok(engine.openQuestion());
    const attempt = engine.session.game!.active!.id;
    ok(engine.answer(ana, attempt, -1, '1/2'));
    ok(engine.answer(ben, attempt, -1, '0.5'));
    ok(engine.answer(cy, attempt, -1, '2'));
    ok(engine.showToOne());
    ok(engine.oneAnswer(one, attempt, -1, '.5'));
    ok(engine.reveal());
    expect(engine.session.phase).toBe('REVEAL');
    expect(engine.session.game!.reveal!.demoted).toEqual([cy]);
  });

  test('lifelines with typed answers: the poll and Go with the Class use what most of the class typed', () => {
    const { engine, ids } = champion([shortQ]);
    const [one, ana, ben, cy] = ids;
    ok(engine.startGame(one));
    ok(engine.openQuestion());
    const attempt = engine.session.game!.active!.id;
    ok(engine.answer(ana, attempt, -1, 'Lincoln'));
    ok(engine.answer(ben, attempt, -1, 'lincoln'));
    ok(engine.answer(cy, attempt, -1, 'Grant'));
    ok(engine.showToOne());
    ok(engine.helpPoll(one, -1));
    expect(engine.session.game!.active!.helpResult).toMatchObject({ type: 'poll', text: 'Lincoln', count: 2, total: 3 });
    const next = champion([shortQ]);
    ok(next.engine.startGame(next.ids[0]));
    ok(next.engine.openQuestion());
    const a2 = next.engine.session.game!.active!.id;
    ok(next.engine.answer(next.ids[1], a2, -1, 'Lincoln'));
    ok(next.engine.answer(next.ids[2], a2, -1, 'lincoln'));
    ok(next.engine.answer(next.ids[3], a2, -1, 'Grant'));
    ok(next.engine.showToOne());
    ok(next.engine.helpTrust(next.ids[0]));
    expect(next.engine.session.game!.active!.oneText).toBe('Lincoln');
  });

  test('with no student devices: Right/Wrong for the class’s Short Answer, the number most of the class gave for a Number Answer', () => {
    const { engine } = champion([shortQ, numberQ]);
    void engine;
    const local = champion([shortQ, numberQ], true).engine;
    ok(local.startNamedRound('Dee'));
    ok(local.openQuestion());
    ok(local.showToClass());
    expect(local.classAnswer(0).ok).toBe(false);
    ok(local.classAnswerTyped({ right: false }));
    ok(local.showToOne());
    expect(local.answerForOne(-1, {}).ok).toBe(false);
    ok(local.answerForOne(-1, { judged: true }));
    ok(local.reveal());
    expect(local.session.game!.reveal!.oneCorrect).toBe(true);
    expect(local.session.game!.reveal!.bankDelta).toBe(200); // beat the class
    ok(local.next());
    ok(local.showToClass());
    expect(local.classAnswerTyped({ text: 'lots' }).ok).toBe(false);
    ok(local.classAnswerTyped({ text: '1/2' }));
    ok(local.showToOne());
    ok(local.answerForOne(-1, { text: '0.5' }));
    ok(local.reveal());
    expect(local.session.game!.reveal!.bankDelta).toBe(100); // the class was right too
  });
});

describe('Peril!', () => {
  function peril(question: Question, teams = true, noDevices = false) {
    const { clock, advance } = makeClock();
    const engine = new PerilEngine(
      createPerilSession({ code: '1', settings: { teams: teams ? { names: ['Red', 'Blue'], assign: 'auto' } : null, treasureTrove: false }, clock, noDevices }),
      clock,
    );
    const ids = noDevices ? [] : ['Ana', 'Ben', 'Cy', 'Dee'].map((n) => (engine.join({ nickname: n }) as { player: { id: string } }).player.id);
    ok(engine.startBoard([{ title: 'C', tiles: [{ value: 100, question, treasureTrove: false }] }]));
    return { engine, ids, advance };
  }

  test('the student who buzzed types the answer for their Team; teammates can’t', () => {
    const { engine, ids, advance } = peril(numberQ);
    ok(engine.pickTile(0, 0));
    ok(engine.armBuzzers());
    ok(engine.buzz(ids[0]));
    const team = engine.player(ids[0])!.teamId;
    const mate = ids.find((id) => id !== ids[0] && engine.player(id)!.teamId === team)!;
    expect(buildPerilView(engine.session, { now: 0, viewerId: ids[0] }).me!.typesAnswer).toBe(true);
    expect(buildPerilView(engine.session, { now: 0, viewerId: mate }).me!.typesAnswer).toBe(false);
    advance(1000);
    expect(engine.answerTyped(mate, '0.5').ok).toBe(false);
    ok(engine.answerTyped(ids[0], '1/2'));
    expect(engine.session.phase).toBe('REVEAL');
    expect(engine.session.open!.result).toMatchObject({ correct: true, points: 100, text: '1/2' });
  });

  test('a Short Answer that missed waits for the teacher; accepted, it scores', () => {
    const { engine, ids, advance } = peril(shortQ, false);
    ok(engine.pickTile(0, 0));
    ok(engine.armBuzzers());
    ok(engine.buzz(ids[1]));
    advance(1000);
    ok(engine.answerTyped(ids[1], 'Abe Lincon'));
    expect(engine.session.phase).toBe('ANSWERING');
    const teacher = buildPerilView(engine.session, { now: 0 });
    expect(teacher.open?.checking).toBe(true);
    expect(teacher.open?.checkingText).toBe('Abe Lincon');
    expect(buildPerilView(engine.session, { now: 0, viewerId: ids[1] }).open?.checkingText).toBeNull();
    ok(engine.review([matchKey('Abe Lincon')]));
    expect(engine.session.open!.result).toMatchObject({ correct: true, points: 100 });
  });

  test('a rejected miss loses the Tile’s value and the buzzers re-arm', () => {
    const { engine, ids, advance } = peril(shortQ, false);
    ok(engine.pickTile(0, 0));
    ok(engine.armBuzzers());
    ok(engine.buzz(ids[1]));
    advance(1000);
    ok(engine.answerTyped(ids[1], 'Grant'));
    ok(engine.review([]));
    expect(engine.session.phase).toBe('BUZZING');
    expect(engine.player(ids[1])!.points).toBe(-100);
  });

  test('with no student devices: Right/Wrong for a Short Answer, the number for a Number Answer', () => {
    const short = peril(shortQ, true, true);
    ok(short.engine.pickTile(0, 0));
    ok(short.engine.armBuzzers());
    ok(short.engine.buzzFor(short.engine.session.teams[0].id));
    expect(short.engine.answerFor(0).ok).toBe(false);
    ok(short.engine.answerForTyped({ judged: true }));
    expect(short.engine.session.teams[0].points).toBe(100);
    const num = peril(numberQ, true, true);
    ok(num.engine.pickTile(0, 0));
    ok(num.engine.armBuzzers());
    ok(num.engine.buzzFor(num.engine.session.teams[1].id));
    ok(num.engine.answerForTyped({ text: '0.25' }));
    expect(num.engine.session.teams[1].points).toBe(-100);
  });
});

describe('Castles', () => {
  function castles(question: Question, perTeam = 3, noDevices = false) {
    const { clock, advance } = makeClock();
    const engine = skippingCountdowns(
      new CastlesEngine(createCastlesSession({ code: '1', title: 'T', questions: [question, question], teamNames: ['Red', 'Blue'], clock, noDevices }), clock),
    );
    if (!noDevices) for (let i = 0; i < perTeam * 2; i++) engine.join({ nickname: `P${i}` });
    ok(engine.start());
    ok(engine.next());
    const s = engine.session;
    const team = s.open!.answeringTeamId;
    const members = s.players.filter((p) => p.teamId === team).map((p) => p.id);
    const others = s.players.filter((p) => p.teamId !== team).map((p) => p.id);
    return { engine, members, others, advance, team };
  }

  test('Short Answer: everyone types, the Team votes among its answers (merged with counts), and the winner goes on', () => {
    const { engine, members, advance } = castles(shortQ);
    const [a, b, c] = members;
    ok(engine.answer(a, -1, 'Abe Lincon'));
    advance(10);
    ok(engine.answer(b, -1, 'Lincoln'));
    advance(10);
    ok(engine.answer(c, -1, 'abe lincon'));
    expect(engine.session.open!.step).toBe('voting');
    const mine = buildCastlesView(engine.session, { now: 0, viewerId: a });
    expect(mine.open?.options?.map((o) => [o.text, o.count, o.right])).toEqual([
      ['Abe Lincon', 2, false],
      ['Lincoln', 1, false],
    ]);
    // The big screen sees that the Team is voting, never the answers.
    const big = buildCastlesView(engine.session, { now: 0 });
    expect(big.open?.options).toBeNull();
    expect(big.open?.teamText).toBeNull();
    ok(engine.pick(a, matchKey('Lincoln')));
    ok(engine.pick(b, matchKey('Lincoln')));
    ok(engine.pick(c, matchKey('abe lincon')));
    expect(engine.session.phase).toBe('CHOOSING');
    expect(engine.session.open!.teamText).toBe('Lincoln');
  });

  test('the vote gets 15 seconds; a tie goes to the answer typed first; a miss goes to the teacher', () => {
    const { engine, members, advance } = castles(shortQ, 2);
    const [a, b] = members;
    ok(engine.answer(a, -1, 'Grant'));
    advance(10);
    ok(engine.answer(b, -1, 'Lincoln'));
    expect(engine.session.open!.deadline).toBe(engine.clock.now() + TYPED_VOTE_MS);
    ok(engine.pick(b, matchKey('lincoln')));
    ok(engine.pick(a, matchKey('grant'))); // a tie: Grant was typed first
    expect(engine.session.open!.step).toBe('checking');
    expect(buildCastlesView(engine.session, { now: 0 }).open?.teamText).toBe('Grant');
    ok(engine.review([]));
    expect(engine.session.open!.steal).toBe(true);
    expect(engine.session.open!.missedText).toBe('Grant');
    expect(engine.session.open!.step).toBe('typing');
  });

  test('no vote when everyone typed the same answer; typing ends with the clock', () => {
    const { engine, members, advance } = castles(shortQ);
    ok(engine.answer(members[0], -1, 'lincoln'));
    ok(engine.answer(members[1], -1, 'Lincoln!'));
    advance(31_000);
    expect(engine.tick()).toBe(true);
    expect(engine.session.phase).toBe('CHOOSING');
  });

  test('the teacher can accept a Team’s Short Answer', () => {
    const { engine, members } = castles(shortQ, 1);
    ok(engine.answer(members[0], -1, 'Honest Abe'));
    expect(engine.session.open!.step).toBe('checking');
    ok(engine.review([matchKey('Honest Abe')]));
    expect(engine.session.phase).toBe('CHOOSING');
    expect(engine.player(members[0])!.rightVotes).toBe(1);
  });

  test('Number Answer: no vote, the value most members typed, equal values merged, checked at once', () => {
    const { engine, members, advance } = castles(numberQ);
    ok(engine.answer(members[0], -1, '3'));
    advance(10);
    ok(engine.answer(members[1], -1, '1/2'));
    advance(10);
    ok(engine.answer(members[2], -1, '.5'));
    expect(engine.session.phase).toBe('CHOOSING');
    expect(engine.session.open!.teamText).toBe('1/2');
  });

  test('Number Answer: a tie goes to the value typed first', () => {
    const { engine, members, advance } = castles(numberQ, 2);
    ok(engine.answer(members[0], -1, '3'));
    advance(10);
    ok(engine.answer(members[1], -1, '0.5'));
    expect(engine.session.open!.steal).toBe(true);
    expect(engine.session.open!.missedText).toBe('3');
  });

  test('with no student devices: the teacher taps the choice and the game checks it; types the number; Right/Wrong only for Short Answer', () => {
    const mc = castles(mcQ, 0, true);
    ok(mc.engine.answerFor(0));
    expect(mc.engine.session.open!.steal).toBe(true);
    expect(mc.engine.answerFor(0).ok).toBe(false); // already crossed out
    ok(mc.engine.answerFor(1));
    expect(mc.engine.session.phase).toBe('CHOOSING');

    const num = castles(marginQ, 0, true);
    expect(num.engine.answerForTyped('pi').ok).toBe(false);
    ok(num.engine.answerForTyped('3.1'));
    expect(num.engine.session.phase).toBe('CHOOSING');

    const short = castles(shortQ, 0, true);
    ok(short.engine.judge(false));
    expect(short.engine.session.open!.steal).toBe(true);
  });
});
