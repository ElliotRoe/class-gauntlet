import { expect, test, type Browser, type Page } from '@playwright/test';

// The game's music on the teacher's screen: which loop, which level and which
// stings play at each moment of a real game. You can't hear in a test, so it
// reads the player's log (dev builds put it on window.__music) and checks
// the order and timing. Production builds have no log, so these skip there.

// No GPU needed: headless Chrome's GPU process can be killed on a busy machine.
test.use({ launchOptions: { args: ['--disable-gpu'] } });

type Heard = { at: number; what: 'play' | 'level' | 'stop' | 'sting'; id?: string; level?: number; beat?: number };

async function heard(page: Page): Promise<Heard[]> {
  return page.evaluate(() => (window as unknown as { __music?: { events: Heard[] } }).__music?.events.map((e) => ({ ...e })) ?? []);
}

/** The log as short lines: "play lobby 0", "level 2", "sting open", "stop". */
function lines(events: Heard[]): string[] {
  return events.map((e) => (e.what === 'play' ? `play ${e.id} ${e.level}` : e.what === 'level' ? `level ${e.level}` : e.what === 'sting' ? `sting ${e.id}` : 'stop'));
}

/** Waits until the log has `expected` in order (other lines may come between). */
async function expectHeard(page: Page, expected: string[]) {
  await expect
    .poll(
      async () => {
        const got = lines(await heard(page));
        let i = 0;
        for (const line of got) if (line === expected[i]) i++;
        return i === expected.length ? 'ok' : got.join(' | ');
      },
      { timeout: 40_000 },
    )
    .toBe('ok');
}

async function teacherPage(browser: Browser, offline = false) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  if (offline) await context.route(/peer\.(classgauntlet\.com|teacher\.dev)|\/api\/turn/, (route) => route.abort());
  const teacher = await context.newPage();
  const errors: string[] = [];
  teacher.on('pageerror', (e) => errors.push(e.message));
  teacher.on('console', (m) => {
    // Network noise isn't the music's: the blocked matchmaking server in the
    // offline games, and the workspace's Connection Check.
    if (m.type() === 'error' && !/Failed to load resource|CORS policy|peerjs|ERR_/.test(m.text())) errors.push(m.text());
  });
  await teacher.goto('/games');
  const dev = await teacher.evaluate(() => 'AudioContext' in window);
  return { teacher, errors, dev };
}

async function joinAs(browser: Browser, pin: string, nickname: string): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await page.goto(`/join?code=${pin}`);
  await page.getByLabel('Your name').fill(nickname);
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.getByRole('heading', { name: 'You’re in!' })).toBeVisible({ timeout: 30_000 });
  return page;
}

async function needsLog(page: Page) {
  await page.waitForURL('**/host');
  const hasLog = await page.evaluate(() => '__music' in window);
  test.skip(!hasLog, 'The music log is only in dev builds.');
}

test('Classic: lobby, Hear Ye!, the ramp, +5 steps it down, Time’s Up!, Huzzah!, Crowned!', async ({ browser }) => {
  test.setTimeout(150_000);
  const { teacher, errors } = await teacherPage(browser);
  await teacher.getByRole('button', { name: 'Classic', exact: true }).click();
  await teacher.getByRole('link', { name: /Host Classic/ }).click();
  await teacher.getByRole('button', { name: /^−6 \+ 14 = \?/ }).click();
  await teacher.getByRole('button', { name: /^9 − 15 = \?/ }).click({ modifiers: ['ControlOrMeta'] });
  await teacher.getByRole('button', { name: 'Add the 2 selected questions' }).first().click();
  await teacher.getByRole('button', { name: /Open the lobby/ }).click();
  await needsLog(teacher);
  await expect(teacher.locator('.lobby .status')).toHaveCount(0, { timeout: 30_000 });
  const pin = (await teacher.locator('.pin strong').textContent())!.replace(/\D/g, '');
  await expectHeard(teacher, ['play lobby 0']);

  const ana = await joinAs(browser, pin, 'Ana');
  const ben = await joinAs(browser, pin, 'Ben');
  await teacher.getByRole('button', { name: 'Start' }).click();
  // Question 1: nobody answers. 20 s on the clock.
  await expectHeard(teacher, ['play lobby 0', 'play question 0', 'sting open']);
  const opened = (await heard(teacher)).find((e) => e.what === 'sting' && e.id === 'open')!.at;
  await expectHeard(teacher, ['play question 0', 'level 1', 'level 2']);
  // +5 at about 4 s left: back to Hurry, then the last 5 seconds again.
  await teacher.getByRole('button', { name: 'Add 5 seconds' }).click();
  await expectHeard(teacher, ['level 1', 'level 2', 'level 1', 'level 2', 'stop', 'sting timeup']);
  const log = await heard(teacher);
  const levels = log.filter((e) => e.what === 'level');
  // Each change lands on a whole beat, about when the clock says it should.
  for (const l of levels) expect(Number.isInteger(l.beat)).toBe(true);
  // The clock starts after the 3 s Countdown that follows the sting.
  expect(levels[0].at - opened).toBeGreaterThan(12_000);
  expect(levels[0].at - opened).toBeLessThan(14_500);
  expect(levels[1].at - opened).toBeGreaterThan(17_000);
  expect(levels[1].at - opened).toBeLessThan(19_500);
  // Nobody answered: no Huzzah! or Alas.
  expect(lines(log).filter((l) => l === 'sting correct' || l === 'sting wrong')).toEqual([]);

  // Question 2: both right, early. Hear Ye!, then Huzzah! and no Time’s Up!
  await teacher.getByRole('button', { name: /Next question/ }).click();
  await expectHeard(teacher, ['sting timeup', 'play question 0', 'sting open']);
  await ana.getByRole('button', { name: /^[A-D]: −6$/ }).click();
  await ben.getByRole('button', { name: /^[A-D]: −6$/ }).click();
  await expectHeard(teacher, ['sting open', 'stop', 'sting correct']);
  expect(lines(await heard(teacher)).filter((l) => l === 'sting timeup')).toHaveLength(1);

  await teacher.getByRole('button', { name: /See the report/ }).click();
  await expectHeard(teacher, ['sting correct', 'play victory 0']);
  await teacher.getByRole('button', { name: /Finish and save to History/ }).click();
  await expect(teacher.getByRole('heading', { name: 'Game over' })).toBeVisible();
  // The students' phones never load the music.
  for (const phone of [ana, ben]) expect(await phone.evaluate(() => (window as unknown as { __music?: { events: unknown[] } }).__music?.events.length ?? 0)).toBe(0);
  expect(errors).toEqual([]);
});

test('Champion with no student devices: lobby, quiet Spotlight, Calm question, the reveal, Crowned!', async ({ browser }) => {
  const { teacher, errors } = await teacherPage(browser, true);
  await teacher.getByRole('button', { name: 'Champion', exact: true }).click();
  await teacher.getByRole('switch', { name: 'Use student devices' }).uncheck();
  await teacher.getByRole('link', { name: /Host Champion/ }).click();
  await teacher.getByRole('button', { name: /^Add all/ }).click();
  await teacher.getByRole('button', { name: /Open the game/ }).click();
  await needsLog(teacher);
  await expectHeard(teacher, ['play lobby 0']);
  await teacher.getByLabel('First champion’s name').fill('Ana');
  await teacher.getByRole('button', { name: 'Start' }).click();
  await expectHeard(teacher, ['play lobby 0', 'stop']);
  await teacher.getByRole('button', { name: /Begin/ }).click();
  await expectHeard(teacher, ['stop', 'play question 0', 'sting open']);
  await teacher.keyboard.press('ArrowRight');
  // The class sees the question after the Countdown.
  await expect(teacher.locator('.question')).toBeVisible();
  await teacher.keyboard.press('b');
  await teacher.getByRole('button', { name: /Show Ana the question/ }).click();
  await teacher.getByRole('button', { name: /^A: / }).click();
  await expect(teacher.locator('.verdict')).toBeVisible({ timeout: 10_000 });
  // ONE_LOCKED's drumroll is Last 5 seconds; then the reveal stops the loop with Huzzah! or Alas.
  await expectHeard(teacher, ['sting open', 'level 2', 'stop']);
  const after = lines(await heard(teacher));
  expect(after.some((l) => l === 'sting correct' || l === 'sting wrong')).toBe(true);
  await teacher.getByRole('button', { name: 'Menu' }).click();
  await teacher.getByRole('button', { name: 'End the game' }).click();
  await expect(teacher.getByRole('heading', { name: 'Champions of the realm' })).toBeVisible();
  await expectHeard(teacher, ['play victory 0']);
  // No student devices: no clock, so the question never ramps up (only the drumroll).
  expect(lines(await heard(teacher)).filter((l) => l === 'level 1')).toEqual([]);
  expect(errors).toEqual([]);
});

test('Peril! with no student devices: lobby, the board, a Tile, the reveal, back to the board, Crowned!', async ({ browser }) => {
  const { teacher, errors } = await teacherPage(browser, true);
  await teacher.getByRole('button', { name: 'Peril!', exact: true }).click();
  await teacher.getByRole('switch', { name: 'Use student devices' }).uncheck();
  await teacher.getByRole('link', { name: /Host Peril!/ }).click();
  await teacher.getByLabel('Number of teams').fill('2');
  await teacher.getByLabel('Column 1 title').fill('Integers');
  await teacher.getByRole('button', { name: /^Add all \d+/ }).click();
  await teacher.getByRole('button', { name: /Open the game/ }).click();
  await needsLog(teacher);
  await expectHeard(teacher, ['play lobby 0']);
  await teacher.getByLabel('Team name').nth(0).fill('Iron Wyverns');
  await teacher.getByLabel('Team name').nth(0).press('Tab');
  await teacher.getByLabel('Team name').nth(1).fill('Gilded Griffins');
  await teacher.getByLabel('Team name').nth(1).press('Tab');
  await teacher.getByRole('button', { name: 'Rules' }).click();
  await teacher.getByRole('checkbox', { name: /Treasure Trove/ }).uncheck();
  await teacher.getByRole('button', { name: 'Save' }).click();
  await teacher.getByRole('button', { name: 'Start' }).click();
  await expectHeard(teacher, ['play lobby 0', 'play board 0']);

  await teacher.getByRole('button', { name: 'Integers for 100' }).click();
  await expectHeard(teacher, ['play board 0', 'play question 0', 'sting open']);
  await teacher.keyboard.press('ArrowRight');
  await expect(teacher.getByText('Who was first?')).toBeVisible();
  await teacher.getByRole('button', { name: /Gilded Griffins/ }).click();
  await teacher.getByRole('button', { name: /^B: / }).click();
  // Right: the reveal (stop + Huzzah!). Wrong: a gentle Alas while the Tile stays open.
  await expect.poll(async () => lines(await heard(teacher)).some((l) => l === 'sting correct' || l === 'sting wrong'), { timeout: 10_000 }).toBe(true);
  await teacher.getByRole('button', { name: 'End game' }).click();
  await expect(teacher.getByRole('heading', { name: 'Champions of the realm' })).toBeVisible();
  await expectHeard(teacher, ['sting open', 'play victory 0']);
  // No student devices: Calm only.
  expect(lines(await heard(teacher)).filter((l) => l.startsWith('level ') && l !== 'level 0')).toEqual([]);
  expect(errors).toEqual([]);
});

test('Classic with no student devices, and the music button: off, on, volume, remembered', async ({ browser }) => {
  const { teacher, errors } = await teacherPage(browser, true);
  await teacher.getByRole('button', { name: 'Classic', exact: true }).click();
  await teacher.getByRole('switch', { name: 'Use student devices' }).uncheck();
  await teacher.getByRole('link', { name: /Host Classic/ }).click();
  await teacher.getByRole('button', { name: /^−6 \+ 14 = \?/ }).click();
  await teacher.getByRole('button', { name: /^9 − 15 = \?/ }).click({ modifiers: ['ControlOrMeta'] });
  await teacher.getByRole('button', { name: 'Add the 2 selected questions' }).first().click();
  await teacher.getByRole('button', { name: /Open the game/ }).click();
  await needsLog(teacher);
  await expectHeard(teacher, ['play lobby 0']);

  await teacher.getByRole('button', { name: 'Turn music off' }).click();
  expect(await teacher.evaluate(() => localStorage.getItem('classgauntlet:music-muted'))).toBe('1');
  await teacher.getByRole('button', { name: 'Turn music on' }).click();
  await teacher.getByRole('button', { name: 'Music volume' }).click();
  await teacher.getByRole('slider', { name: 'Music volume' }).fill('0.3');
  expect(await teacher.evaluate(() => localStorage.getItem('classgauntlet:music-volume'))).toBe('0.3');
  await teacher.keyboard.press('Escape');

  await teacher.getByRole('button', { name: 'Start' }).click();
  await expectHeard(teacher, ['play lobby 0', 'play question 0', 'sting open']);
  await teacher.getByRole('button', { name: /Show the answer/ }).click();
  await expectHeard(teacher, ['sting open', 'stop', 'sting correct']);
  await teacher.keyboard.press('PageDown');
  await expectHeard(teacher, ['sting correct', 'play question 0', 'sting open']);
  // The Countdown first: PageDown would skip it, so wait for the question.
  await expect(teacher.getByRole('button', { name: /Show the answer/ })).toBeVisible();
  await teacher.keyboard.press('PageDown');
  await expectHeard(teacher, ['sting correct', 'sting open', 'stop', 'sting correct']);
  await teacher.getByRole('button', { name: /Finish/ }).click();
  await expect(teacher.getByRole('heading', { name: 'That’s every question!' })).toBeVisible();
  await expectHeard(teacher, ['play victory 0']);
  await teacher.getByRole('button', { name: 'End the review' }).click();
  await expect(teacher.getByRole('link', { name: 'Back to games' })).toBeVisible();
  // Leaving the game stops the music.
  await teacher.getByRole('link', { name: 'Back to games' }).click();
  await expect(teacher).toHaveURL(/\/games$/);
  await expectHeard(teacher, ['play victory 0', 'stop']);
  expect(errors).toEqual([]);
});

test('A timed Classic question with the matchmaking server down: the ramp, +5 and Time’s Up! from the real clock', async ({ browser }) => {
  // The host runs the clock itself, so a question resumed from a save plays out
  // with no network at all: two students seated, nobody answers, 20 s to go.
  test.setTimeout(90_000);
  const { teacher, errors } = await teacherPage(browser, true);
  await teacher.getByRole('button', { name: 'Classic', exact: true }).click();
  await teacher.getByRole('link', { name: /Host Classic/ }).click();
  await teacher.getByRole('button', { name: /^−6 \+ 14 = \?/ }).click();
  await teacher.getByRole('button', { name: /^9 − 15 = \?/ }).click({ modifiers: ['ControlOrMeta'] });
  await teacher.getByRole('button', { name: 'Add the 2 selected questions' }).first().click();
  await teacher.getByRole('button', { name: /Open the lobby/ }).click();
  await needsLog(teacher);
  const deadline = await teacher.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('classgauntlet:host')!);
    const now = Date.now();
    const seat = (id: string, nickname: string) => ({ id, secret: id, nickname, points: 0, joinedAt: now, connected: false });
    Object.assign(saved.session, { players: [seat('a', 'Ana'), seat('b', 'Ben')], phase: 'QUESTION', index: 0, answers: [[]], openedAt: now, deadline: now + 20_000 });
    localStorage.setItem('classgauntlet:host', JSON.stringify(saved));
    return saved.session.deadline as number;
  });
  await teacher.goto('/games');
  await teacher.getByRole('button', { name: 'Resume' }).click();
  await teacher.waitForURL('**/host');
  await teacher.locator('body').click({ position: { x: 5, y: 5 } });
  // A reload mid-question: the loop, no Hear Ye!
  await expectHeard(teacher, ['play question 0', 'level 1', 'level 2']);
  await teacher.getByRole('button', { name: 'Add 5 seconds' }).click();
  await expectHeard(teacher, ['play question 0', 'level 1', 'level 2', 'level 1', 'level 2', 'stop', 'sting timeup']);
  const log = await heard(teacher);
  expect(lines(log)).not.toContain('sting open');
  const levels = log.filter((e) => e.what === 'level');
  for (const l of levels) expect(Number.isInteger(l.beat)).toBe(true);
  // Hurry at 10 s left and the last 5 seconds at 5 s left, within a beat and a check (0.45 s + 0.25 s).
  const late = (at: number, left: number) => at - (deadline - left * 1000);
  expect(late(levels[0].at, 10)).toBeGreaterThanOrEqual(-50);
  expect(late(levels[0].at, 10)).toBeLessThan(800);
  expect(late(levels[1].at, 5)).toBeGreaterThanOrEqual(-50);
  expect(late(levels[1].at, 5)).toBeLessThan(800);
  // Nobody answered: Time’s Up! and no verdict.
  expect(lines(log).filter((l) => l === 'sting correct' || l === 'sting wrong')).toEqual([]);
  // Next question: Hear Ye!
  await teacher.getByRole('button', { name: /Next question/ }).click();
  await expectHeard(teacher, ['sting timeup', 'play question 0', 'sting open']);
  expect(errors).toEqual([]);
});
