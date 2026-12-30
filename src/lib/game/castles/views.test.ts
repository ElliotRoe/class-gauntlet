import { skippingCountdowns } from '../skip-countdowns';
import { expect, test } from 'bun:test';
import { CastlesEngine, createCastlesSession } from './engine';
import { buildCastlesView } from './views';

function game() {
  let now = 0;
  let seed = 11;
  const clock = { now: () => now, random: () => (seed = (seed * 16807) % 2147483647) / 2147483647 };
  const engine = skippingCountdowns(new CastlesEngine(
    createCastlesSession({
      code: '123456',
      title: 'Fractions',
      teamNames: ['Red', 'Blue', 'Gold'],
      questions: [0, 1, 2].map((i) => ({ id: `q${i}`, prompt: `Question ${i}`, choices: ['A', 'B', 'C'], correct: 2, explanation: 'Because.' })),
      settings: { shuffleAnswers: false, answerSeconds: 30 },
      clock,
    }),
    clock,
  ));
  const ids = ['Ana', 'Ben', 'Cy', 'Dee', 'Eve', 'Fin'].map((nickname) => {
    const joined = engine.join({ nickname });
    if (!joined.ok) throw new Error(joined.message);
    return joined.player.id;
  });
  const members = (teamId: string) => engine.session.players.filter((p) => p.teamId === teamId).map((p) => p.id);
  return { engine, ids, members, view: (viewerId?: string) => buildCastlesView(engine.session, { now, viewerId }) };
}

test('nobody sees the right answer while a Team (or the Steal) is answering, and the crossed-out choice shows on the Steal', () => {
  const { engine, members, view } = game();
  engine.start();
  engine.next(); // skip the building intro
  const [first, second] = engine.session.order;
  expect(view().open).toMatchObject({ prompt: 'Question 0', choices: ['A', 'B', 'C'], correct: null, explanation: null, remainingMs: 30_000, steal: false });
  for (const id of members(first)) engine.answer(id, 0);
  expect(view().open).toMatchObject({ steal: true, crossedOut: 0, correct: null, answeringTeamId: second });
  for (const id of members(second)) engine.answer(id, 1);
  expect(view().phase).toBe('RESULT');
  expect(view().open).toMatchObject({ correct: 2, explanation: 'Because.', result: { kind: 'missed' } });
});

test('a Team’s vote tallies go only to its own members, and only they may answer or choose', () => {
  const { engine, members, view } = game();
  engine.start();
  engine.next(); // skip the building intro
  const [first, second] = engine.session.order;
  const [a, b] = members(first);
  const outsider = members(second)[0];
  engine.answer(a, 2);
  expect(view(b).open!.tally).toEqual([0, 0, 1]);
  expect(view(outsider).open!.tally).toBeNull();
  expect(view().open!.tally).toBeNull();
  expect(view(b).me).toMatchObject({ canAnswer: true, myVote: null });
  expect(view(outsider).me!.canAnswer).toBe(false);

  engine.answer(b, 2);
  expect(view().phase).toBe('CHOOSING');
  expect(view().open!.correct).toBe(2); // the question is over once it's answered right
  expect(view(a).me!.canChoose).toBe(true);
  expect(view(outsider).me!.canChoose).toBe(false);
  expect(view(a).open!.targets!.length).toBe(2);
  engine.choose(a, second);
  expect(view(b).open!.targetTally).toEqual({ [second]: 1 });
  expect(view().open!.targetTally).toBeNull();
});

test('every Castle shows its Bricks left, its Shield and whether its Team are Rogues; standings rank them', () => {
  const { engine, members, view } = game();
  engine.start();
  engine.next(); // skip the building intro
  const [first, , third] = engine.session.order;
  for (const id of members(first)) engine.answer(id, 2);
  for (const id of members(first)) engine.choose(id, third);
  const castle = view().castles.find((c) => c.id === third)!;
  expect(castle).toMatchObject({ bricksLeft: 8, shield: false, rogue: false, inGame: true });
  expect(view().maxBricks).toBe(10);
  expect(view().standings[2]).toMatchObject({ teamId: third, rank: 3, bricksLeft: 8 });
  expect(view().open!.result).toMatchObject({ kind: 'knocked', bricks: 2, teamName: engine.team(first)!.name, targetName: engine.team(third)!.name });
});

test('students may design their Castle only in the lobby', () => {
  const { engine, ids, view } = game();
  expect(view(ids[0]).me!.canCustomize).toBe(true);
  engine.start();
  engine.next(); // skip the building intro
  expect(view(ids[0]).me!.canCustomize).toBe(false);
});

test('phones see an attack as incoming, with the target as it was, until it lands on the projector', () => {
  const { engine, members, view } = game();
  engine.start();
  engine.next(); // skip the building intro
  const [first, , third] = engine.session.order;
  for (const id of members(first)) engine.answer(id, 2);
  for (const id of members(first)) engine.choose(id, third);
  const student = members(third)[0];
  expect(view(student).open!.result).toMatchObject({ kind: 'knocked', bricks: 2, incoming: true });
  expect(view(student).castles.find((c) => c.id === third)!.bricksLeft).toBe(10);
  // The projector itself always sees the outcome.
  expect(view().open!.result!.incoming).toBe(false);
  expect(view().castles.find((c) => c.id === third)!.bricksLeft).toBe(8);
  expect(engine.landed().ok).toBe(true);
  expect(view(student).open!.result!.incoming).toBe(false);
  expect(view(student).castles.find((c) => c.id === third)!.bricksLeft).toBe(8);
  expect(engine.landed().ok).toBe(false); // once
});
