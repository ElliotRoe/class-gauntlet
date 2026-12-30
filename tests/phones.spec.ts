import { devices, expect, test, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { kindQuestions, longQuestions, seedBank } from './helpers/long-bank';

// Every phone screen for the new Answer Kinds, on a small iPhone and a Pixel 7:
// typing a Short Answer (and changing it), the number pad, the Castles vote, and
// a long question with a tall Picture. Screenshots land in test-results for a look.

function phoneOf(name: string): BrowserContextOptions {
  // Chromium plays both phones: only their size, density and touch matter here.
  const { defaultBrowserType: _browser, ...options } = devices[name];
  return options;
}

const phones = [
  { name: 'iPhone SE', options: { ...phoneOf('iPhone SE'), viewport: { width: 375, height: 667 } } },
  { name: 'Pixel 7', options: phoneOf('Pixel 7') },
];

async function teacherWith(browser: Browser, questions: object[]): Promise<Page> {
  const teacher = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  await seedBank(teacher, questions);
  await teacher.goto('/games');
  return teacher;
}

async function openLobby(teacher: Page, mode: 'Classic' | 'Castles'): Promise<string> {
  await teacher.getByRole('button', { name: mode, exact: true }).click();
  await teacher.getByRole('switch', { name: 'Use student devices' }).check();
  await teacher.getByRole('link', { name: new RegExp(`Host ${mode}`) }).click();
  await teacher.getByRole('button', { name: /^Add all \d+/ }).click();
  if (mode === 'Castles') await teacher.getByLabel('Number of teams').fill('2');
  await teacher.getByRole('button', { name: /Open the lobby/ }).click();
  await expect(teacher.locator('.lobby .status')).toHaveCount(0, { timeout: 30_000 });
  return (await teacher.locator('.pin strong').textContent())!.replace(/\D/g, '');
}

async function join(browser: Browser, options: BrowserContextOptions, pin: string, nickname: string, heading: string): Promise<Page> {
  const page = await (await browser.newContext(options)).newPage();
  await page.goto(`/join?code=${pin}`);
  await page.getByLabel('Your name').fill(nickname);
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.getByRole('heading', { name: heading })).toBeVisible({ timeout: 30_000 });
  return page;
}

/** Nothing on the page is wider than the phone. */
async function expectNoSideways(page: Page) {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(wide, 'the page scrolls sideways').toBeLessThanOrEqual(1);
}

for (const phone of phones) {
  test.describe(phone.name, () => {
    test('Classic: a Short Answer typed and changed, the teacher’s review, the number pad, and a long question with a picture', async ({ browser }, info) => {
      const shot = (page: Page, name: string) => page.screenshot({ path: info.outputPath(`${phone.name}-${name}.png`) });
      const teacher = await teacherWith(browser, [...kindQuestions, longQuestions[0]]);
      const pin = await openLobby(teacher, 'Classic');
      const ana = await join(browser, phone.options, pin, 'Ana', 'You’re in!');
      const ben = await join(browser, phone.options, pin, 'Ben', 'You’re in!');
      await teacher.getByRole('button', { name: 'Start' }).click();

      // The Countdown, then the question and the box.
      await expect(ana.getByText('Next question in')).toBeVisible();
      await shot(ana, '1-countdown');
      const box = ana.getByLabel('Your answer');
      await expect(box).toBeVisible({ timeout: 10_000 });
      await expect(box).toHaveAttribute('autocorrect', 'off');
      await expect(box).toHaveAttribute('autocapitalize', 'off');
      await expect(box).toHaveAttribute('spellcheck', 'false');
      await expect(box).toHaveAttribute('enterkeyhint', 'send');
      await expect(box).toHaveAttribute('maxlength', '80');
      await box.fill('Paris');
      await shot(ana, '2-short-typed');
      await box.press('Enter');
      await expect(ana.getByText(/Sent: Paris/)).toBeVisible();
      // She changes her mind before the answers lock.
      await box.fill('Pari');
      await ana.getByRole('button', { name: 'Change' }).click();
      await expect(ana.getByText(/Sent: Pari\./)).toBeVisible();
      await expectNoSideways(ana);
      await shot(ana, '3-short-sent');
      await ben.getByLabel('Your answer').fill('PARIS!');
      await ben.getByRole('button', { name: 'Send' }).click();

      // "Pari" didn't match: the teacher reviews it while phones wait.
      const review = teacher.getByTestId('review');
      await expect(review).toBeVisible();
      await expect(ana.getByRole('heading', { name: 'Checking answers…' })).toBeVisible();
      await shot(ana, '4-checking');
      await review.getByRole('button', { name: /Pari/ }).click();
      await review.getByRole('button', { name: 'Accept 1 and continue ▸' }).click();
      await expect(ana.getByRole('heading', { name: 'Correct!' })).toBeVisible();
      await expect(ben.getByRole('heading', { name: 'Correct!' })).toBeVisible();
      await shot(ana, '5-short-reveal');

      // The number pad: big keys, never the phone's keyboard.
      await teacher.getByRole('button', { name: /Next question/ }).click();
      await expect(ana.getByRole('button', { name: 'Fraction bar' })).toBeVisible({ timeout: 10_000 });
      await expect(ana.locator('input')).toHaveCount(0);
      for (const key of ['3', 'Fraction bar', '4']) await ana.getByRole('button', { name: key, exact: true }).click();
      await expect(ana.getByLabel('Your number')).toContainText('3/4');
      await expect(ana.getByLabel('Your number')).toContainText('= 0.75');
      const keyBox = (await ana.getByRole('button', { name: '5', exact: true }).boundingBox())!;
      expect(keyBox.height, 'number keys are big enough to tap').toBeGreaterThanOrEqual(44);
      await expectNoSideways(ana);
      await shot(ana, '6-number-pad');
      await ana.getByRole('button', { name: 'Send my answer' }).click();
      await expect(ana.getByText(/Sent: 3\/4/)).toBeVisible();
      expect(await ana.evaluate(() => document.activeElement?.tagName)).not.toBe('INPUT');
      for (const key of ['0', 'Decimal point', '7', '5']) await ben.getByRole('button', { name: key, exact: true }).click();
      await ben.getByRole('button', { name: 'Send my answer' }).click();
      await expect(ana.getByRole('heading', { name: 'Correct!' })).toBeVisible();
      await shot(ana, '7-number-reveal');

      // A long question with a tall picture: the answers are still reachable.
      await teacher.getByRole('button', { name: /Next question/ }).click();
      await expect(ana.locator('.prompt img')).toBeVisible({ timeout: 10_000 });
      await expectNoSideways(ana);
      await shot(ana, '8-long-question');
      await ana.getByRole('button', { name: /^[A-D]: 60 metres$/ }).click();
      await expect(ana.getByText(/Tap another to change it/)).toBeVisible();
      await ana.screenshot({ path: info.outputPath(`${phone.name}-9-long-answered.png`), fullPage: true });
    });

    test('Castles: the Team types, votes between its answers, and the winner is checked', async ({ browser }, info) => {
      const shot = (page: Page, name: string) => page.screenshot({ path: info.outputPath(`${phone.name}-castles-${name}.png`) });
      const teacher = await teacherWith(browser, [kindQuestions[0]]);
      const pin = await openLobby(teacher, 'Castles');
      const all: Page[] = [];
      for (const name of ['Ana', 'Ben', 'Cy', 'Di']) all.push(await join(browser, phone.options, pin, name, 'Build your castle'));
      await expectNoSideways(all[0]);
      await teacher.getByRole('button', { name: 'Start' }).click();

      await expect(teacher.getByRole('heading', { name: /’s turn$/ })).toBeVisible({ timeout: 15_000 });
      await expect(teacher.getByTestId('question-card').locator('.prompt')).toBeVisible({ timeout: 10_000 });
      // The answering Team's phones get the box; the others watch.
      let team: Page[] = [];
      await expect
        .poll(async () => {
          team = [];
          for (const page of all) if (await page.getByLabel('Your answer').isVisible()) team.push(page);
          return team.length;
        })
        .toBe(2);
      const watcher = all.find((page) => !team.includes(page))!;
      await shot(team[0], '1-typing');
      await shot(watcher, '2-watching');

      await team[0].getByLabel('Your answer').fill('Paris');
      await team[0].getByRole('button', { name: 'Send' }).click();
      await team[1].getByLabel('Your answer').fill('Lyon');
      await team[1].getByRole('button', { name: 'Send' }).click();

      // Two different answers: the Team votes. The big screen only says so.
      const options = team[0].getByRole('group', { name: 'Your team’s answers' });
      await expect(options).toBeVisible();
      await expect(teacher.getByText(/is voting…/)).toBeVisible();
      await expect(teacher.getByTestId('question-card')).not.toContainText('Lyon');
      await expectNoSideways(team[0]);
      await shot(team[0], '3-voting');
      await options.getByRole('button', { name: /Paris/ }).click();
      await expect(options.getByRole('button', { name: /Paris/ })).toHaveAttribute('aria-pressed', 'true');
      await shot(team[0], '4-voted');
      await team[1].getByRole('group', { name: 'Your team’s answers' }).getByRole('button', { name: /Paris/ }).click();

      // Everyone voted, so it ends at once; Paris is right.
      await expect(team[0].getByText(/You got it!/)).toBeVisible({ timeout: 10_000 });
      await shot(team[0], '5-right');
    });
  });
}
