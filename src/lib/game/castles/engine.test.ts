import { skippingCountdowns } from '../skip-countdowns';
import { describe, expect, test } from 'bun:test';
import type { Question } from '../types';
import { CastlesEngine, createCastlesSession } from './engine';
import { BUILD_MS, type CastlesSettings } from './types';

/** Questions whose right answer is always choice 1. */
const questions = (n: number): Question[] =>
  Array.from({ length: n }, (_, i) => ({ id: `q${i}`, prompt: `Question ${i}`, choices: ['A', 'B', 'C', 'D'], correct: 1 }));

function setup(teamNames: string[], students: string[], settings: Partial<CastlesSettings> = {}, options: { noDevices?: boolean; questionCount?: number } = {}) {
  let now = 1_000_000;
  let seed = 7;
  const clock = {
    now: () => now,
    random: () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  };
  const session = createCastlesSession({
    code: '123456',
    title: 'Unit 4',
    questions: questions(options.questionCount ?? 10),
    teamNames,
    settings: { shuffleAnswers: false, ...settings },
    noDevices: options.noDevices,
    clock,
  });
  const engine = skippingCountdowns(new CastlesEngine(session, clock));
  const ids = students.map((nickname) => {
    const joined = engine.join({ nickname });
    if (!joined.ok) throw new Error(joined.message);
    return joined.player.id;
  });
  const ok = (result: { ok: boolean; message?: string }) => expect(result).toEqual({ ok: true });
  const team = (id: string) => engine.session.teams.find((t) => t.id === id)!;
  const teamOf = (playerId: string) => engine.player(playerId)!.teamId!;
  const membersOf = (teamId: string) => engine.session.players.filter((p) => p.teamId === teamId).map((p) => p.id);
  /** Every member of the answering Team votes for `choice`. */
  const answerAll = (choice: number) => {
    for (const id of membersOf(engine.session.open!.answeringTeamId)) ok(engine.answer(id, choice));
  };
  /** Every member of the Team that earned the attack votes for `target`. */
  const chooseAll = (target: string) => {
    for (const id of membersOf(engine.session.open!.earned!.teamId)) ok(engine.choose(id, target));
  };
  return { engine, ids, ok, team, teamOf, membersOf, answerAll, chooseAll, advance: (ms: number) => (now += ms) };
}

describe('Castles turns', () => {
  test('the castles are built before the first question: no question and no clock until the horn, then the first Team answers with a full clock', () => {
    const { engine, ok, advance } = setup(['Red', 'Blue'], ['Ana', 'Ben'], { answerSeconds: 30 });
    ok(engine.start());
    const s = engine.session;
    expect(s.phase).toBe('BUILDING');
    expect(s.open).toBeNull();
    expect(s.buildingUntil).toBe(1_000_000 + BUILD_MS);
    advance(BUILD_MS - 1);
    expect(engine.tick()).toBe(false);
    expect(s.phase).toBe('BUILDING');
    advance(1);
    expect(engine.tick()).toBe(true);
    expect(s.phase).toBe('ANSWERING');
    expect(s.buildingUntil).toBeNull();
    expect(s.open!.answeringTeamId).toBe(s.order[0]);
    expect(s.open!.deadline).toBe(1_000_000 + BUILD_MS + 30_000);
  });

  test('the teacher can skip the building, and with no student devices it builds too (with no clock after)', () => {
    const { engine, ok } = setup(['Red', 'Blue'], [], {}, { noDevices: true });
    ok(engine.start());
    expect(engine.session.phase).toBe('BUILDING');
    ok(engine.next());
    expect(engine.session.phase).toBe('ANSWERING');
    expect(engine.session.open!.deadline).toBeNull();
  });

  test('Teams take turns in a fixed order; a right answer knocks two Bricks out of the Castle the Team chooses', () => {
    const { engine, ok, team, answerAll, chooseAll } = setup(['Red', 'Blue', 'Gold'], ['Ana', 'Ben', 'Cy', 'Dee', 'Eve', 'Fin']);
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    const s = engine.session;
    expect([...s.order].sort()).toEqual(s.teams.map((t) => t.id).sort());
    const [first, second, third] = s.order;
    expect(s.phase).toBe('ANSWERING');
    expect(s.open!.answeringTeamId).toBe(first);
    expect(s.open!.steal).toBe(false);

    answerAll(1);
    expect(s.phase).toBe('CHOOSING');
    expect(s.open!.earned).toMatchObject({ teamId: first, bricks: 2 });

    chooseAll(third);
    expect(s.phase).toBe('RESULT');
    expect(team(third).knocked).toBe(2);
    expect(team(first).landed).toBe(1);
    expect(s.open!.result).toMatchObject({ kind: 'knocked', teamId: first, targetId: third, bricks: 2, destroyed: false });

    ok(engine.next());
    expect(s.phase).toBe('ANSWERING');
    expect(s.open!.answeringTeamId).toBe(second);
  });

  test('a wrong answer goes to the next Team as a Steal with the wrong choice crossed out, for one Brick; the turn order carries on from the Team that missed', () => {
    const { engine, ok, team, answerAll, chooseAll } = setup(['Red', 'Blue', 'Gold'], ['Ana', 'Ben', 'Cy']);
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    const s = engine.session;
    const [first, second, third] = s.order;

    answerAll(3);
    expect(s.phase).toBe('ANSWERING');
    expect(s.open).toMatchObject({ steal: true, answeringTeamId: second, crossedOut: 3, turnTeamId: first });

    answerAll(1);
    expect(s.open!.earned).toMatchObject({ teamId: second, bricks: 1 });
    chooseAll(third);
    expect(team(third).knocked).toBe(1);

    ok(engine.next());
    expect(s.open!.answeringTeamId).toBe(second); // the turn after the first Team's, not after the stealer's
    expect(s.open!.steal).toBe(false);
  });

  test('a missed Steal ends the question with nobody earning an attack', () => {
    const { engine, ok, answerAll } = setup(['Red', 'Blue'], ['Ana', 'Ben']);
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    answerAll(0);
    answerAll(2);
    expect(engine.session.phase).toBe('RESULT');
    expect(engine.session.open!.result).toMatchObject({ kind: 'missed', teamId: null });
  });

  test('a Team vote with no answer when the time runs out counts as wrong', () => {
    const { engine, ok, advance } = setup(['Red', 'Blue'], ['Ana', 'Ben'], { answerSeconds: 30 });
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    const [first, second] = engine.session.order;
    advance(29_000);
    expect(engine.tick()).toBe(false);
    advance(1_000);
    expect(engine.tick()).toBe(true);
    expect(engine.session.open).toMatchObject({ steal: true, answeringTeamId: second, crossedOut: null, turnTeamId: first });
  });
});

describe('Castles attacks', () => {
  test('a Shield blocks the next attack, big or small, and then comes down', () => {
    const { engine, ok, team, answerAll, chooseAll } = setup(['Red', 'Blue'], ['Ana', 'Ben']);
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    const s = engine.session;
    const [first, second] = s.order;
    answerAll(1);
    chooseAll('shield');
    expect(team(first).shield).toBe(true);
    expect(s.open!.result).toMatchObject({ kind: 'shield', teamId: first });

    ok(engine.next());
    answerAll(1);
    expect(engine.canShield(second)).toBe(true);
    chooseAll(first);
    expect(s.open!.result).toMatchObject({ kind: 'blocked', targetId: first });
    expect(team(first).knocked).toBe(0);
    expect(team(first).shield).toBe(false);
    expect(team(second).landed).toBe(0);
  });

  test('a Team with its Shield up has to attack; a Team can’t attack its own Castle', () => {
    const { engine, ok, membersOf, answerAll, chooseAll } = setup(['Red', 'Blue', 'Gold'], ['Ana', 'Ben', 'Cy']);
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    const s = engine.session;
    const [first, second] = s.order;
    answerAll(1);
    chooseAll('shield');
    ok(engine.next()); // second
    answerAll(0);
    answerAll(0); // third misses the Steal too
    ok(engine.next()); // third
    answerAll(0);
    answerAll(1); // first steals
    expect(s.open!.earned!.teamId).toBe(first);
    const [member] = membersOf(first);
    expect(engine.choose(member, 'shield').ok).toBe(false);
    expect(engine.choose(member, first).ok).toBe(false);
    chooseAll(second);
    expect(s.phase).toBe('RESULT');
  });

  test('a Castle can’t be attacked twice in a row, by anyone, unless it’s the only one left to attack', () => {
    const { engine, ok, membersOf, answerAll, chooseAll } = setup(['Red', 'Blue', 'Gold'], ['Ana', 'Ben', 'Cy']);
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    const s = engine.session;
    const [first, second, third] = s.order;
    answerAll(1);
    chooseAll(third);
    ok(engine.next()); // second's turn
    answerAll(1);
    expect(engine.targets(second)).toEqual([first]);
    expect(engine.choose(membersOf(second)[0], third).ok).toBe(false);
    chooseAll(first);
    ok(engine.next()); // third's turn: first was just attacked, second is left
    answerAll(1);
    expect(engine.targets(third)).toEqual([second]);
    chooseAll(second);
    ok(engine.next()); // first's turn: second was just attacked, so only third
    answerAll(1);
    expect(engine.targets(first)).toEqual([third]);
  });

  test('when the Castle just attacked is the only one a Team can attack, it may attack it again', () => {
    const { engine, ok, answerAll, chooseAll } = setup(['Red', 'Blue'], ['Ana', 'Ben']);
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    const [first, second] = engine.session.order;
    answerAll(1);
    chooseAll(second);
    ok(engine.next());
    answerAll(0); // second misses, first steals
    answerAll(1);
    expect(engine.targets(first)).toEqual([second]);
  });

  test('a tie in the vote on what to do is broken at random among only the tied choices; with no votes, a random Castle it may attack', () => {
    const { engine, ok, membersOf, answerAll, advance } = setup(['Red', 'Blue', 'Gold', 'Green'], ['Ana', 'Ben', 'Cy', 'Dee', 'Eve', 'Fin', 'Gus', 'Hal']);
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    const s = engine.session;
    const [first, second, third] = s.order;
    answerAll(1);
    const [a, b] = membersOf(first);
    ok(engine.choose(a, second));
    ok(engine.choose(b, third));
    expect(s.phase).toBe('RESULT');
    expect([second, third]).toContain(s.open!.result!.targetId!);

    ok(engine.next());
    answerAll(1);
    advance(s.settings.chooseSeconds * 1000);
    expect(engine.tick()).toBe(true);
    expect(s.open!.result!.kind).toBe('knocked');
    expect(engine.targets(second)).not.toContain(second);
  });
});

describe('Castles: Rogues and the end', () => {
  test('a Castle with no Bricks left is destroyed; its Team plays on as Rogues, knocking out one Brick at a time and never raising a Shield', () => {
    const { engine, ok, team, membersOf, answerAll, chooseAll } = setup(['Red', 'Blue', 'Gold'], ['Ana', 'Ben', 'Cy'], { rightAnswersToDestroy: 1 });
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    const s = engine.session;
    const [first, second, third] = s.order;
    answerAll(1);
    chooseAll(third); // 2 Bricks: Gold's Castle had only 2
    expect(team(third).destroyedOrder).toBe(1);
    expect(s.open!.result).toMatchObject({ destroyed: true });
    expect(engine.targets(second)).toEqual([first]);

    ok(engine.next()); // second
    answerAll(0);
    answerAll(1); // third, a Rogue, steals
    expect(s.open!.earned).toMatchObject({ teamId: third, bricks: 1 });
    expect(engine.choose(membersOf(third)[0], 'shield').ok).toBe(false);
    chooseAll(first);
    expect(team(first).knocked).toBe(1);
  });

  test('when one Castle is left the game goes to the final standings: standing Castles by Bricks left, then Rogues, most recently destroyed first', () => {
    const { engine, ok, answerAll, chooseAll } = setup(['Red', 'Blue', 'Gold'], ['Ana', 'Ben', 'Cy'], { rightAnswersToDestroy: 1 });
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    const s = engine.session;
    const [first, second, third] = s.order;
    answerAll(1);
    chooseAll(third);
    ok(engine.next());
    answerAll(1);
    chooseAll(first);
    expect(s.phase).toBe('RESULT');
    ok(engine.next());
    expect(s.phase).toBe('FINAL');
    expect(engine.ranking().map((row) => [row.teamId, row.rank])).toEqual([
      [second, 1],
      [first, 2],
      [third, 3],
    ]);
  });

  test('the teacher can end the game at any time; Castles still standing rank by Bricks left, then by attacks landed', () => {
    const { engine, ok, answerAll, chooseAll } = setup(['Red', 'Blue', 'Gold'], ['Ana', 'Ben', 'Cy']);
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    const [first, second, third] = engine.session.order;
    answerAll(1);
    chooseAll(third);
    ok(engine.next());
    answerAll(1);
    chooseAll(first);
    ok(engine.endSession());
    expect(engine.session.phase).toBe('ENDED');
    expect(engine.ranking().map((row) => [row.teamId, row.rank])).toEqual([
      [second, 1],
      [first, 2],
      [third, 3],
    ]);
  });
});


describe('Castles with no student devices', () => {
  test('the teacher judges each answer Right or Wrong and taps what the Team chose; nothing runs on a clock', () => {
    const { engine, ok, team, advance } = setup(['Red', 'Blue', 'Gold'], [], {}, { noDevices: true });
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    const s = engine.session;
    expect(s.order).toHaveLength(3);
    const [first, second, third] = s.order;
    expect(s.open!.deadline).toBeNull();
    advance(600_000);
    expect(engine.tick()).toBe(false);

    ok(engine.judge(false));
    expect(s.open).toMatchObject({ steal: true, answeringTeamId: second });
    ok(engine.judge(true));
    expect(s.phase).toBe('CHOOSING');
    expect(engine.chooseFor(second).ok).toBe(false); // its own Castle
    ok(engine.chooseFor(third));
    expect(team(third).knocked).toBe(1);
    ok(engine.next());
    expect(s.open!.answeringTeamId).toBe(second);
    expect(engine.answer('nobody', 1).ok).toBe(false);
    void first;
  });

  test('Right and Wrong are only for games with no student devices', () => {
    const { engine, ok } = setup(['Red', 'Blue'], ['Ana', 'Ben']);
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    expect(engine.judge(true).ok).toBe(false);
  });
});

describe('Castles: who plays', () => {
  test('a Team with nobody connected is skipped, for its turn and for the Steal, and comes back when someone reconnects; its Castle can still be attacked', () => {
    const { engine, ok, membersOf, answerAll, chooseAll } = setup(['Red', 'Blue', 'Gold'], ['Ana', 'Ben', 'Cy']);
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    const s = engine.session;
    const [first, second, third] = s.order;
    const [blue] = membersOf(second);
    engine.setConnected(blue, false);
    answerAll(0);
    expect(s.open!.answeringTeamId).toBe(third); // Steal skips the empty Team
    answerAll(1);
    expect(engine.targets(third)).toContain(second);
    chooseAll(second);
    ok(engine.next());
    expect(s.open!.answeringTeamId).toBe(third); // second's turn is skipped
    engine.setConnected(blue, true);
    answerAll(0);
    expect(s.open!.answeringTeamId).toBe(first);
  });

  test('a Team that gets its first student after the start joins at the end of the turn order', () => {
    const { engine, ok } = setup(['Red', 'Blue', 'Gold'], ['Ana', 'Ben']);
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    const s = engine.session;
    expect(s.order).toHaveLength(2);
    const joined = engine.join({ nickname: 'Cy' });
    if (!joined.ok) throw new Error(joined.message);
    expect(s.order).toHaveLength(3);
    expect(s.order[2]).toBe(joined.player.teamId!);
  });

  test('when students choose, they pick a Team in the lobby; the teacher can still move anyone', () => {
    const { engine, ok, ids } = setup(['Red', 'Blue'], ['Ana', 'Ben'], { assign: 'manual' });
    const [ana, ben] = ids;
    const [red, blue] = engine.session.teams.map((t) => t.id);
    expect(engine.player(ana)!.teamId).toBeNull();
    ok(engine.chooseTeam(ana, red));
    ok(engine.chooseTeam(ben, red));
    ok(engine.moveToTeam(ben, blue));
    expect(engine.player(ben)!.teamId).toBe(blue);
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    expect(engine.chooseTeam(ana, blue).ok).toBe(false);
  });

  test('when the teacher sets the Teams, students can’t choose', () => {
    const { engine, ids } = setup(['Red', 'Blue'], ['Ana']);
    expect(engine.chooseTeam(ids[0], engine.session.teams[1].id).ok).toBe(false);
  });
});

describe('Castles design', () => {
  test('any member mixes and matches their Team’s Castle in the lobby: each part’s shape, top, flag and colour; no two Teams share a keep colour', () => {
    const { engine, ok, teamOf, ids } = setup(['Red', 'Blue'], ['Ana', 'Ben']);
    const [ana] = ids;
    const mine = teamOf(ana);
    const other = engine.session.teams.find((t) => t.id !== mine)!;
    ok(engine.customize(ana, { name: 'Rock Stars', left: { shape: 'bastion', top: 'dome', color: 'vert' }, middle: { shape: 'chapel', flag: 'gonfalon' } }));
    expect(engine.team(mine)).toMatchObject({
      name: 'Rock Stars',
      parts: { left: { shape: 'bastion', top: 'dome', color: 'vert' }, middle: { shape: 'chapel', flag: 'gonfalon' } },
    });
    // Towers may share colours with anyone; the keep's colour is the Team's own.
    ok(engine.customize(ana, { right: { color: other.parts.middle.color } }));
    expect(engine.customize(ana, { middle: { color: other.parts.middle.color } }).ok).toBe(false);
    expect(engine.customize(ana, { left: { shape: 'chapel' as never } }).ok).toBe(false); // a keep shape on a tower
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    expect(engine.customize(ana, { name: 'Late' }).ok).toBe(false);
  });

  test('the teacher can edit any Castle, even mid-game', () => {
    const { engine, ok } = setup(['Red', 'Blue'], ['Ana', 'Ben']);
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    const team = engine.session.teams[0];
    ok(engine.customizeFor(team.id, { name: 'Kind Knights' }));
    expect(team.name).toBe('Kind Knights');
    expect(engine.customizeFor(team.id, { name: '  ' }).ok).toBe(false);
  });
});

describe('Castles Stampede', () => {
  /** Plays the first Team to three right answers in a row: its turn, a Steal, its turn again. Returns the Team ids. */
  function threeInARow(t: ReturnType<typeof setup>) {
    const s = t.engine.session;
    const [first, second, third] = s.order;
    t.answerAll(1); // first: 1 in a row
    t.chooseAll(second);
    t.ok(t.engine.next());
    t.answerAll(0); // second misses; third steals
    t.answerAll(1);
    t.chooseAll(first);
    t.ok(t.engine.next());
    t.answerAll(0); // third misses; first steals: 2 in a row
    t.answerAll(1);
    t.chooseAll(third);
    t.ok(t.engine.next());
    t.answerAll(1); // first's turn: 3 in a row
    return { first, second, third };
  }

  test('three right answers in a row, Steals included, earn a Stampede the Team keeps until it chooses to use it; a miss starts the count again', () => {
    const t = setup(['Red', 'Blue', 'Gold'], ['Ana', 'Ben', 'Cy']);
    t.ok(t.engine.start());
    t.ok(t.engine.next()); // skip the building intro
    const s = t.engine.session;
    const { first, second, third } = threeInARow(t);
    expect(t.team(second).streak).toBe(0);
    expect(t.team(third).streak).toBe(0);
    // The third right answer earns the Stampede; this turn's attack is still the cannon.
    expect(t.team(first)).toMatchObject({ stampedes: 1, streak: 0 });
    expect(s.open!.earned).toMatchObject({ teamId: first, bricks: 2, weapon: 'cannon' });
    t.chooseAll(second); // saves it
    expect(t.team(first).stampedes).toBe(1);
    expect(s.open!.result).toMatchObject({ weapon: 'cannon', bricks: 2 });
    // Later, on a Steal, the Team spends it: four Bricks.
    t.ok(t.engine.next()); // second's turn
    t.answerAll(0);
    t.answerAll(0); // third misses the Steal too
    t.ok(t.engine.next()); // third's turn
    t.answerAll(0); // first steals
    t.answerAll(1);
    expect(s.open!.earned).toMatchObject({ teamId: first, weapon: 'arrow', bricks: 1 });
    const before = t.team(third).knocked; // second was attacked last, so third
    t.chooseAll(`stampede:${third}`);
    expect(t.team(third).knocked).toBe(before + 4);
    expect(s.open!.result).toMatchObject({ kind: 'knocked', weapon: 'stampede', bricks: 4, targetId: third });
    expect(t.team(first).stampedes).toBe(0);
  });

  test('a Team holds one Stampede at a time, can’t Stampede without one, and loses it when its Castle falls', () => {
    const t = setup(['Red', 'Blue', 'Gold'], ['Ana', 'Ben', 'Cy'], { rightAnswersToDestroy: 4 });
    t.ok(t.engine.start());
    t.ok(t.engine.next()); // skip the building intro
    const { first, second } = threeInARow(t);
    const [member] = t.membersOf(first);
    expect(t.engine.choose(member, `stampede:${first}`).ok).toBe(false); // not its own Castle
    t.chooseAll(`stampede:${second}`);
    expect(t.team(first).stampedes).toBe(0);
    t.ok(t.engine.next());
    expect(t.engine.choose(t.membersOf(second)[0], `stampede:${first}`).ok).toBe(false); // not answering, and none saved
    t.team(first).stampedes = 1;
    t.team(first).knocked = 7;
    t.answerAll(1); // second right: attacks first and destroys it
    t.chooseAll(first);
    expect(t.team(first)).toMatchObject({ stampedes: 0 });
    expect(t.team(first).destroyedOrder).not.toBeNull();
  });

  test('a Shield blocks a Stampede, and the Stampede is spent', () => {
    const t = setup(['Red', 'Blue', 'Gold'], ['Ana', 'Ben', 'Cy']);
    t.ok(t.engine.start());
    t.ok(t.engine.next()); // skip the building intro
    const { first, second } = threeInARow(t);
    t.team(second).shield = true;
    t.chooseAll(`stampede:${second}`);
    expect(t.engine.session.open!.result).toMatchObject({ kind: 'blocked', weapon: 'stampede', targetId: second });
    expect(t.team(second)).toMatchObject({ knocked: 2, shield: false });
    expect(t.team(first).stampedes).toBe(0);
  });

  test('Rogues never earn a Stampede: their right answers stay at one Brick', () => {
    const { engine, ok, team, answerAll, chooseAll } = setup(['Red', 'Blue', 'Gold'], ['Ana', 'Ben', 'Cy'], { rightAnswersToDestroy: 1 });
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    const s = engine.session;
    const [first, , third] = s.order;
    answerAll(1);
    chooseAll(third); // third destroyed
    for (let i = 0; i < 3; i++) {
      ok(engine.next());
      while (s.open!.answeringTeamId !== third) {
        answerAll(0);
        if (s.phase === 'RESULT') ok(engine.next());
      }
      answerAll(1);
      expect(s.open!.earned).toMatchObject({ teamId: third, bricks: 1, weapon: 'rogues' });
      chooseAll(engine.targets(third)[0] ?? first);
      if (engine.standing().length <= 1) break;
    }
    expect(team(third).stampedes).toBe(0);
  });
});

describe('Castles rules and questions', () => {
  test('changing the right answers to destroy a Castle mid-game keeps the Bricks already knocked out, and never destroys a Castle by itself', () => {
    const { engine, ok, team, answerAll, chooseAll } = setup(['Red', 'Blue'], ['Ana', 'Ben'], { rightAnswersToDestroy: 5 });
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    const [, second] = engine.session.order;
    answerAll(1);
    chooseAll(second);
    expect(team(second).knocked).toBe(2);
    ok(engine.updateSettings({ rightAnswersToDestroy: 4 }));
    expect(engine.ranking().find((row) => row.teamId === second)!.bricksLeft).toBe(6);
    ok(engine.updateSettings({ rightAnswersToDestroy: 1 }));
    expect(team(second).destroyedOrder).toBeNull();
    expect(engine.ranking().find((row) => row.teamId === second)!.bricksLeft).toBe(1);
    expect(engine.updateSettings({ rightAnswersToDestroy: 0 }).ok).toBe(false);
    expect(engine.updateSettings({ answerSeconds: 2 }).ok).toBe(false);
  });

  test('every question is asked once before any repeats', () => {
    const { engine, ok, answerAll } = setup(['Red', 'Blue'], ['Ana', 'Ben'], { shuffleQuestions: true }, { questionCount: 5 });
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    const asked: string[] = [];
    for (let i = 0; i < 7; i++) {
      asked.push(engine.session.open!.question.id);
      answerAll(0);
      answerAll(0);
      ok(engine.next());
    }
    expect(new Set(asked.slice(0, 5)).size).toBe(5);
  });

  test('the teacher can add time to the running clock', () => {
    const { engine, ok, advance } = setup(['Red', 'Blue'], ['Ana', 'Ben'], { answerSeconds: 30 });
    ok(engine.start());
    ok(engine.next()); // skip the building intro
    ok(engine.extendTime(5));
    advance(30_000);
    expect(engine.tick()).toBe(false);
    advance(5_000);
    expect(engine.tick()).toBe(true);
    expect(engine.extendTime(0).ok).toBe(false);
  });
});

describe('Changing the number of Teams in the lobby', () => {
  const sizes = (g: ReturnType<typeof setup>) => g.engine.session.teams.map((t) => g.membersOf(t.id).length);
  const six = ['Ana', 'Ben', 'Cy', 'Dee', 'Eve', 'Fin'];

  test('a new Team has its own colour and takes just enough students to stay even', () => {
    const g = setup(['Red', 'Blue'], six);
    const before = new Map(g.ids.map((id) => [id, g.teamOf(id)]));
    g.ok(g.engine.addTeam('Green'));
    expect(g.engine.session.teams.map((t) => t.name)).toEqual(['Red', 'Blue', 'Green']);
    expect(new Set(g.engine.session.teams.map((t) => t.parts.middle.color)).size).toBe(3);
    expect(sizes(g)).toEqual([2, 2, 2]);
    expect(g.ids.filter((id) => g.teamOf(id) !== before.get(id))).toHaveLength(2);
  });

  test('a new Team takes a colour freed by a rebuilt Castle, never one in use', () => {
    const g = setup(['Red', 'Blue'], []);
    g.ok(g.engine.customizeFor(g.engine.session.teams[0].id, { middle: { color: 'or' } }));
    for (let i = 0; i < 6; i++) g.ok(g.engine.addTeam(`Team ${i}`));
    expect(new Set(g.engine.session.teams.map((t) => t.parts.middle.color)).size).toBe(8);
    expect(g.engine.addTeam('Ninth').ok).toBe(false);
  });

  test('removing a Team takes the smallest, and its students join the others', () => {
    const g = setup(['Red', 'Blue', 'Green'], six);
    const [red, blue] = g.engine.session.teams;
    g.ok(g.engine.moveToTeam(g.membersOf(blue.id)[0], red.id));
    g.ok(g.engine.removeTeam());
    expect(g.engine.session.teams.map((t) => t.name)).toEqual(['Red', 'Green']);
    expect(sizes(g)).toEqual([3, 3]);
    expect(g.engine.removeTeam().ok).toBe(false);
  });

  test('where students choose, a new Team waits for them and a removed one sends them back to choose', () => {
    const g = setup(['Red', 'Blue'], ['Ana', 'Ben', 'Cy'], { assign: 'manual' });
    const [red, blue] = g.engine.session.teams;
    g.ok(g.engine.chooseTeam(g.ids[0], red.id));
    g.ok(g.engine.chooseTeam(g.ids[1], red.id));
    g.ok(g.engine.chooseTeam(g.ids[2], blue.id));
    g.ok(g.engine.addTeam('Green'));
    expect(sizes(g)).toEqual([2, 1, 0]);
    g.ok(g.engine.removeTeam());
    expect(g.engine.session.teams.map((t) => t.name)).toEqual(['Red', 'Blue']);
    g.ok(g.engine.addTeam('Green'));
    g.ok(g.engine.chooseTeam(g.ids[1], g.engine.session.teams[2].id));
    g.ok(g.engine.removeTeam());
    expect(g.engine.player(g.ids[1])!.teamId).toBeNull();
    expect(g.engine.player(g.ids[0])!.teamId).toBe(red.id);
  });

  test('the Teams are set once the game starts', () => {
    const g = setup(['Red', 'Blue', 'Green'], six);
    g.ok(g.engine.start());
    expect(g.engine.addTeam('Gold').ok).toBe(false);
    expect(g.engine.removeTeam().ok).toBe(false);
  });
});
