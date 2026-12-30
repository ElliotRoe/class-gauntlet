/**
 * Dev only: the Castles preview scenes (/dev/castles). Each builds a real
 * CastlesEngine with made-up Teams and students, moves it to just before the
 * moment to show (`setup`), and holds the command that plays it (`play`), so
 * Replay can start over from scratch. Nothing here touches the network.
 */
import { CastlesEngine, createCastlesSession } from '../game/castles/engine';
import { CASTLE_COLORS, FLAG_STYLES, KEEP_SHAPES, stampedeAt, TOP_STYLES, TOWER_SHAPES, type Target } from '../game/castles/types';
import type { Question } from '../game/types';

const questions: Question[] = [
  { id: 'p1', prompt: '−6 + 14 = ?', choices: ['−8', '8', '20', '−20'], correct: 1, explanation: 'Start at −6 and count 14 to the right.' },
  { id: 'p2', prompt: 'What is ¾ of 12?', choices: ['3', '9', '6', '8'], correct: 1 },
  { id: 'p3', prompt: 'Which is the largest?', choices: ['0.5', '⅖', '0.45', '⁴⁄₁₀'], correct: 0 },
];

const names = ['Iron Wyverns', 'Gilded Griffins', 'Rune Ravens', 'Bold Badgers', 'Misty Mages', 'Oaken Owls', 'Storm Stags', 'Wild Wolves'];
const kids = ['Ana', 'Ben', 'Cy', 'Dee', 'Eve', 'Fin', 'Gus', 'Hal', 'Ida', 'Jo', 'Kai', 'Lu', 'Max', 'Nia', 'Oz', 'Pia'];

/** A preview game and the helpers scenes use to move it along. */
export class Rig {
  readonly engine: CastlesEngine;
  constructor(options: { teams?: number; devices?: boolean; destroy?: number } = {}) {
    const teams = options.teams ?? 4;
    const devices = options.devices ?? true;
    this.engine = new CastlesEngine(
      createCastlesSession({
        code: '000000',
        title: 'Preview: Fractions review',
        questions,
        teamNames: names.slice(0, teams),
        settings: { shuffleAnswers: false, rightAnswersToDestroy: options.destroy ?? 5, answerSeconds: 60, chooseSeconds: 60 },
        noDevices: !devices,
      }),
    );
    // Give every Castle a different look, so the field shows off the parts.
    this.engine.session.teams.forEach((team, i) => {
      const tower = { shape: TOWER_SHAPES[i % 4], top: TOP_STYLES[(i + 1) % 4], flag: FLAG_STYLES[i % 4], color: CASTLE_COLORS[i] };
      team.parts = {
        left: tower,
        middle: { shape: KEEP_SHAPES[(i + 2) % 4], top: TOP_STYLES[i % 2 ? 0 : 1], flag: FLAG_STYLES[(i + 1) % 4], color: CASTLE_COLORS[i] },
        right: { ...tower },
      };
    });
    if (devices) for (const nickname of kids.slice(0, teams * 2)) this.engine.join({ nickname });
  }
  get s() {
    return this.engine.session;
  }
  /** Team ids in turn order. */
  get order() {
    return this.s.order;
  }
  team(id: string) {
    return this.engine.team(id)!;
  }
  members(teamId: string) {
    return this.s.players.filter((p) => p.teamId === teamId).map((p) => p.id);
  }
  /** Starts the game and skips the building intro, straight to the first question. */
  start() {
    this.engine.start();
    this.engine.next();
    this.skipCountdown();
    return this;
  }
  /** Previews show the question itself, not the Countdown before it. */
  skipCountdown() {
    if (this.engine.counting) this.engine.skipCountdown();
  }
  /** The answering Team answers (every member votes, or the teacher judges with no devices). */
  answer(right: boolean, choice?: number) {
    this.skipCountdown();
    const open = this.s.open!;
    if (this.s.noDevices) return this.engine.judge(right);
    const pick = choice ?? (right ? open.question.correct : (open.question.correct + 1) % open.question.choices.length);
    for (const id of this.members(open.answeringTeamId)) this.engine.answer(id, pick);
    return { ok: true } as const;
  }
  /** The Team that earned the attack chooses (every member votes, or the teacher taps). */
  choose(target: Target) {
    if (this.s.noDevices) return this.engine.chooseFor(target);
    for (const id of this.members(this.s.open!.earned!.teamId)) this.engine.choose(id, target);
    return { ok: true } as const;
  }
  next() {
    const result = this.engine.next();
    this.skipCountdown();
    return result;
  }
  /** Turns go round with nobody getting it, until `teamId` is answering. */
  skipTo(teamId: string) {
    for (let i = 0; i < 20 && this.s.open?.answeringTeamId !== teamId; i++) {
      if (this.s.phase === 'RESULT') this.next();
      else this.answer(false);
    }
  }
  /** A student on a Team, for its phone. */
  student(teamId: string) {
    return this.members(teamId)[0];
  }
}

export type Scene = {
  id: string;
  title: string;
  /** What to look for. */
  note: string;
  group: 'Attacks' | 'Shields' | 'Turns' | 'Stages' | 'No student devices';
  /** Builds the game up to just before the moment. Returns the student whose phone shows beside it (if any). */
  setup: () => { rig: Rig; phone?: string };
  /** Plays the moment; steps run one after another, `ms` apart (stretched at half speed). */
  play?: (rig: Rig) => { steps: (() => unknown)[]; ms?: number };
};

export const scenes: Scene[] = [
  {
    id: 'cannon',
    title: 'Cannon: a right answer, 2 bricks',
    note: 'The cannon cranks up behind the keep, aims, fires; the ball lands, stones fly.',
    group: 'Attacks',
    setup: () => {
      const rig = new Rig().start();
      rig.answer(true);
      return { rig, phone: rig.student(rig.order[0]) };
    },
    play: (rig) => ({ steps: [() => rig.choose(rig.order[2])] }),
  },
  {
    id: 'arrow',
    title: 'Arrow: a Steal, 1 brick',
    note: 'The bow creaks back, the arrow is loosed and thunks into the wall.',
    group: 'Attacks',
    setup: () => {
      const rig = new Rig().start();
      rig.answer(false, 0);
      rig.answer(true);
      return { rig, phone: rig.student(rig.order[1]) };
    },
    play: (rig) => ({ steps: [() => rig.choose(rig.order[3])] }),
  },
  {
    id: 'rogues',
    title: 'Rogues bash a castle, 1 brick',
    note: 'The band scampers down the road, bashes the wall three times and runs home.',
    group: 'Attacks',
    setup: () => {
      const rig = new Rig({ destroy: 1 }).start();
      const [, , third] = rig.order;
      rig.answer(true);
      rig.choose(third);
      rig.next();
      rig.skipTo(third);
      rig.answer(true);
      return { rig, phone: rig.student(third) };
    },
    // Across the field: from the bottom left to the top right, on the diagonal road.
    play: (rig) => ({ steps: [() => rig.choose(rig.order[0])] }),
  },
  {
    id: 'rogues-other-way',
    title: 'Rogues bash a castle from another side',
    note: 'The same band, sent at another castle: they meet its wall on the side their road comes in from.',
    group: 'Attacks',
    setup: () => {
      const rig = new Rig({ destroy: 1 }).start();
      const [, , third] = rig.order;
      rig.answer(true);
      rig.choose(third);
      rig.next();
      rig.skipTo(third);
      rig.answer(true);
      return { rig, phone: rig.student(third) };
    },
    // Straight up the left-hand road, to the castle above.
    play: (rig) => ({ steps: [() => rig.choose(rig.order[3])] }),
  },
  {
    id: 'stampede',
    title: 'Stampede: a saved charge, 4 bricks',
    note: 'The war horn and drums, then knights gallop down the road; every hit throws up dust.',
    group: 'Attacks',
    setup: () => {
      const rig = new Rig().start();
      rig.team(rig.order[0]).stampedes = 1;
      rig.answer(true);
      return { rig, phone: rig.student(rig.order[0]) };
    },
    play: (rig) => ({ steps: [() => rig.choose(stampedeAt(rig.order[1]))] }),
  },
  {
    id: 'stampede-other-way',
    title: 'Stampede at a castle across the field',
    note: 'The charge comes in from another direction: riders hit the wall on the side their road arrives.',
    group: 'Attacks',
    setup: () => {
      const rig = new Rig().start();
      rig.team(rig.order[0]).stampedes = 1;
      rig.answer(true);
      return { rig, phone: rig.student(rig.order[0]) };
    },
    play: (rig) => ({ steps: [() => rig.choose(stampedeAt(rig.order[2]))] }),
  },
  {
    id: 'stampede-earned',
    title: 'Stampede earned: three in a row',
    note: 'The third horseshoe lights and the Stampede badge appears; the Team saves it.',
    group: 'Attacks',
    setup: () => {
      const rig = new Rig().start();
      rig.team(rig.order[0]).streak = 2;
      return { rig, phone: rig.student(rig.order[0]) };
    },
    play: (rig) => ({ steps: [() => rig.answer(true)] }),
  },
  {
    id: 'destroyed',
    title: 'A castle falls; its Team turns Rogue',
    note: 'The last bricks go, the castle crumbles to ruins, and its folk camp outside as Rogues.',
    group: 'Attacks',
    setup: () => {
      const rig = new Rig({ destroy: 1 }).start();
      rig.answer(true);
      return { rig, phone: rig.student(rig.order[1]) };
    },
    play: (rig) => ({ steps: [() => rig.choose(rig.order[1])] }),
  },
  {
    id: 'last-standing',
    title: 'The last castle standing',
    note: 'Two Teams left: the blow that brings one castle down leaves the other the last one standing.',
    group: 'Attacks',
    setup: () => {
      const rig = new Rig({ teams: 2, destroy: 1 }).start();
      rig.answer(true);
      return { rig, phone: rig.student(rig.order[0]) };
    },
    play: (rig) => ({ steps: [() => rig.choose(rig.order[1])] }),
  },
  {
    id: 'shield-up',
    title: 'Shield goes up',
    note: 'A glowing cylinder rises out of the ground round the castle.',
    group: 'Shields',
    setup: () => {
      const rig = new Rig().start();
      rig.answer(true);
      return { rig, phone: rig.student(rig.order[0]) };
    },
    play: (rig) => ({ steps: [() => rig.choose('shield')] }),
  },
  {
    id: 'shield-blocks',
    title: 'Shield blocks a cannonball',
    note: 'The ball hits the Shield: a flash and a clang, and the Shield is spent.',
    group: 'Shields',
    setup: () => {
      const rig = new Rig().start();
      rig.team(rig.order[1]).shield = true;
      rig.answer(true);
      return { rig, phone: rig.student(rig.order[1]) };
    },
    play: (rig) => ({ steps: [() => rig.choose(rig.order[1])] }),
  },
  {
    id: 'not-twice',
    title: 'Not twice in a row',
    note: 'The next Team answers right; the castle just attacked is greyed out, so it must pick another.',
    group: 'Turns',
    setup: () => {
      const rig = new Rig().start();
      rig.answer(true);
      rig.choose(rig.order[2]);
      rig.next();
      return { rig, phone: rig.student(rig.order[1]) };
    },
    play: (rig) => ({ steps: [() => rig.answer(true)] }),
  },
  {
    id: 'steal',
    title: 'A Steal, with the wrong choice crossed out',
    note: 'The first Team missed; the next Team answers for one brick.',
    group: 'Turns',
    setup: () => {
      const rig = new Rig().start();
      rig.answer(false, 2);
      return { rig, phone: rig.student(rig.order[1]) };
    },
  },
  {
    id: 'turn-order',
    title: 'The turn order going round',
    note: 'Nobody gets it, again and again: the Answering marker moves round in order.',
    group: 'Turns',
    setup: () => ({ rig: new Rig().start() }),
    play: (rig) => ({
      ms: 1500,
      steps: Array.from({ length: 12 }, (_, i) => () => (i % 3 === 2 ? rig.next() : rig.answer(false))),
    }),
  },
  {
    id: 'choosing',
    title: 'A Team choosing on its phones',
    note: 'The banner shows “…are choosing”; one of two has voted; the phone shows its tally.',
    group: 'Turns',
    setup: () => {
      const rig = new Rig().start();
      rig.answer(true);
      rig.engine.choose(rig.student(rig.order[0]), rig.order[2]);
      return { rig, phone: rig.members(rig.order[0])[1] };
    },
  },
  {
    id: 'aiming-3',
    title: 'Aiming, 3 Teams',
    note: 'The banner sits in the clear middle band; left-hand castles keep their stats on their outer side.',
    group: 'Turns',
    setup: () => {
      const rig = new Rig({ teams: 3 }).start();
      rig.answer(true);
      return { rig, phone: rig.student(rig.order[0]) };
    },
  },
  {
    id: 'aiming-6',
    title: 'Aiming, 6 Teams',
    note: 'The banner sits in the clear middle band; left-hand castles keep their stats on their outer side.',
    group: 'Turns',
    setup: () => {
      const rig = new Rig({ teams: 6 }).start();
      rig.answer(true);
      return { rig, phone: rig.student(rig.order[0]) };
    },
  },
  {
    id: 'aiming-8',
    title: 'Aiming, 8 Teams',
    note: 'The banner sits in the clear middle band; left-hand castles keep their stats on their outer side.',
    group: 'Turns',
    setup: () => {
      const rig = new Rig({ teams: 8 }).start();
      rig.answer(true);
      return { rig, phone: rig.student(rig.order[0]) };
    },
  },
  {
    id: 'lobby',
    title: 'Lobby: every castle part and colour',
    note: 'Eight Teams, each a different mix of towers, keeps, tops, flags and colours.',
    group: 'Stages',
    setup: () => {
      const rig = new Rig({ teams: 8 });
      return { rig, phone: rig.student(rig.s.teams[0].id) };
    },
  },
  {
    id: 'lobby-no-devices',
    title: 'Lobby with no student devices',
    note: 'Every Team builds its castle at the same time on the one screen; the dice picks a random name and castle.',
    group: 'No student devices',
    setup: () => {
      const rig = new Rig({ devices: false });
      return { rig };
    },
  },
  {
    id: 'intro',
    title: 'The castles being built',
    note: 'The teacher starts: builders swarm every castle, scaffolding goes up, bricks fill in bottom to top, then the flags; a horn, and the first question.',
    group: 'Stages',
    setup: () => {
      const rig = new Rig();
      return { rig, phone: rig.student(rig.s.teams[0].id) };
    },
    play: (rig) => ({ steps: [() => rig.engine.start()] }),
  },
  {
    id: 'intro-no-devices',
    title: 'The castles being built, no student devices',
    note: 'The same build with eight Teams and nobody on a device.',
    group: 'No student devices',
    setup: () => ({ rig: new Rig({ teams: 8, devices: false }) }),
    play: (rig) => ({ steps: [() => rig.engine.start()] }),
  },
  {
    id: 'answering',
    title: 'A Team answering',
    note: 'The question card in the middle; the phone of a student on the answering Team.',
    group: 'Stages',
    setup: () => {
      const rig = new Rig().start();
      return { rig, phone: rig.student(rig.order[0]) };
    },
  },
  {
    id: 'final',
    title: 'End: last castle standing',
    note: 'One castle left: the standings, the fanfare, and each phone’s place.',
    group: 'Stages',
    setup: () => {
      const rig = new Rig({ teams: 3, destroy: 1 }).start();
      const [first, second, third] = rig.order;
      rig.answer(true);
      rig.choose(third);
      rig.next();
      rig.skipTo(second);
      rig.answer(true);
      rig.choose(first);
      return { rig, phone: rig.student(second) };
    },
    play: (rig) => ({ steps: [() => rig.next()] }),
  },
  {
    id: 'ended',
    title: 'End: the teacher ended it',
    note: 'Castles still standing rank by bricks left, then Rogues.',
    group: 'Stages',
    setup: () => {
      const rig = new Rig({ destroy: 2 }).start();
      rig.answer(true);
      rig.choose(rig.order[2]);
      rig.next();
      rig.answer(true);
      rig.choose(rig.order[3]);
      rig.next();
      return { rig, phone: rig.student(rig.order[0]) };
    },
    play: (rig) => ({ steps: [() => rig.engine.endSession()] }),
  },
  {
    id: 'no-devices-judge',
    title: 'No devices: Right or Wrong',
    note: 'The teacher taps the answer the Team gives out loud (the buttons work here); then taps a castle, and the result plays.',
    group: 'No student devices',
    setup: () => ({ rig: new Rig({ devices: false }).start() }),
    play: (rig) => ({
      ms: 2600,
      steps: [
        () => rig.engine.answerFor(rig.engine.session.open!.question.correct),
        () => rig.engine.chooseFor(rig.engine.targets(rig.order[0])[0]),
      ],
    }),
  },
  {
    id: 'no-devices-target',
    title: 'No devices: the teacher taps a target',
    note: 'Click a castle to fire; Raise Shield and Stampede sit over the attacker (they work here).',
    group: 'No student devices',
    setup: () => {
      const rig = new Rig({ devices: false }).start();
      rig.team(rig.order[0]).stampedes = 1;
      rig.answer(true);
      return { rig };
    },
    // After a moment the teacher clicks a castle, and the Cannon fires at it.
    play: (rig) => ({ ms: 2000, steps: [() => {}, () => rig.engine.chooseFor(rig.engine.targets(rig.order[0])[1] ?? rig.engine.targets(rig.order[0])[0])] }),
  },
];
