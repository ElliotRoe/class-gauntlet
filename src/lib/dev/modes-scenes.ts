/**
 * Dev only: the Champion and Peril! preview scenes (/dev/modes). Each builds a
 * real engine with made-up students, moves it to just before the moment to show
 * (`setup`), and holds the commands that play it (`play`), so Replay can start
 * over from scratch. Nothing here touches the network.
 */
import { createSession, Engine } from '../game/engine';
import { createPerilSession, PerilEngine } from '../game/peril/engine';
import type { Column } from '../game/peril/types';
import type { Question } from '../game/types';

const questions: Question[] = [
  { id: 'q1', prompt: '−6 + 14 = ?', choices: ['−8', '8', '20', '−20'], correct: 1, explanation: 'Start at −6 and count 14 to the right.' },
  { id: 'q2', prompt: 'What is ¾ of 12?', choices: ['3', '9', '6', '8'], correct: 1 },
  { id: 'q3', prompt: 'Which is the largest?', choices: ['0.5', '⅖', '0.45', '⁴⁄₁₀'], correct: 0 },
  { id: 'q4', prompt: 'What is 7 × 8?', choices: ['54', '56', '64', '48'], correct: 1 },
];
const kids = ['Ana', 'Ben', 'Cy', 'Dee', 'Eve', 'Fin', 'Gus', 'Hal', 'Ida', 'Jo', 'Kai', 'Lu', 'Max', 'Nia', 'Oz', 'Pia'];

type Plan = { steps: (() => unknown)[]; ms?: number };
export type Scene = {
  id: string;
  title: string;
  /** What to look for. */
  note: string;
  group: 'Champion' | 'Peril!';
  /** Builds the game up to just before the moment. `phone` is the student whose phone shows beside it (Peril! only). */
  setup: () => { engine: Engine | PerilEngine; phone?: string };
  /** Plays the moment: steps run one after another, `ms` apart. */
  play?: (engine: Engine | PerilEngine) => Plan;
};

function champion(options: { devices?: boolean; students?: number } = {}) {
  const devices = options.devices ?? true;
  const engine = new Engine(
    createSession({ code: '000000', setTitle: 'Preview: Fractions review', questions, settings: { shuffleAnswers: false, timerSeconds: 60 }, noDevices: !devices }),
  );
  if (devices) for (const nickname of kids.slice(0, options.students ?? 10)) engine.join({ nickname });
  return engine;
}

function peril() {
  const engine = new PerilEngine(createPerilSession({ code: '000000', settings: { shuffleAnswers: false } }));
  for (const nickname of kids.slice(0, 4)) engine.join({ nickname });
  const titles = ['Fractions', 'Integers', 'Times tables'];
  const board: Column[] = titles.map((title, c) => ({
    title,
    tiles: [1, 2, 3].map((row) => ({ value: row * 100, question: questions[(c + row) % questions.length], treasureTrove: c === 1 && row === 2 })),
  }));
  engine.startBoard(board);
  engine.session.players.forEach((p, i) => (p.points = [600, 300, 900, 200][i]));
  return engine;
}

export const scenes: Scene[] = [
  {
    id: 'champion-intro',
    title: 'Round intro: the four steps',
    note: 'No student devices: the four pixel step scenes loop their frames under the heading.',
    group: 'Champion',
    setup: () => {
      const engine = champion({ devices: false });
      engine.startNamedRound('Ana');
      return { engine };
    },
  },
  {
    id: 'champion-spotlight',
    title: 'Spotlight sweep',
    note: 'The class in dithered dark; the pixel spotlight wanders and lands on the champion.',
    group: 'Champion',
    setup: () => {
      const engine = champion({ students: 14 });
      engine.startGame();
      return { engine };
    },
  },
  {
    id: 'champion-versus',
    title: 'Versus: beam, shields, VS, coin',
    note: 'One Chance lost, a Prize Pot, two Class Streak gems. When the question passes to the champion, the dithered beam steps up.',
    group: 'Champion',
    setup: () => {
      const engine = champion();
      engine.startGame();
      const game = engine.session.game!;
      game.strikes = 1;
      game.bank = 140;
      game.classStreak = 2;
      engine.openQuestion();
      // Previews show the question itself, not the Countdown before it.
      if (engine.counting) engine.skipCountdown();
      return { engine };
    },
    play: (engine) => ({ steps: [() => (engine as Engine).lock()] }),
  },
  {
    id: 'champion-end',
    title: 'End: podium and confetti',
    note: 'The round ends (pixel confetti), then the Scoreboard, then the game ends on the shared pixel podium.',
    group: 'Champion',
    setup: () => {
      const engine = champion({ students: 7 });
      engine.session.players.forEach((p, i) => (p.points = [420, 380, 510, 150, 260, 90, 300][i] ?? 0));
      engine.startGame();
      engine.session.game!.strikes = 1;
      engine.openQuestion();
      // Previews show the question itself, not the Countdown before it.
      if (engine.counting) engine.skipCountdown();
      engine.lock();
      engine.showToOne();
      return { engine };
    },
    // The champion misses on their last Chance: the round ends (confetti), then the Scoreboard, then the end.
    play: (engine) => {
      const e = engine as Engine;
      // Long enough after the reveal for the right answer to hold (Arena's REVEAL_HOLD_MS) and the round-over panel to be read.
      return { steps: [() => e.answerForOne(0), () => e.reveal(), () => e.next(), () => e.endSession()], ms: 4500 };
    },
  },
  {
    id: 'peril-trove',
    title: 'Treasure Trove reveal',
    note: 'The player in Control picks the Treasure Trove tile: the chest rattles and bursts open, on the projector and on their phone.',
    group: 'Peril!',
    setup: () => {
      const engine = peril();
      return { engine, phone: engine.session.control ?? undefined };
    },
    play: (engine) => ({ steps: [() => (engine as PerilEngine).pickTile(1, 1)] }),
  },
  {
    id: 'peril-end',
    title: 'End screen',
    note: '“Champions of the realm” with the shared pixel podium and confetti.',
    group: 'Peril!',
    setup: () => ({ engine: peril() }),
    play: (engine) => ({ steps: [() => engine.endSession()] }),
  },
];
