import { expect, test, type Browser, type Page } from '@playwright/test';
import { expectOnScreenAndClick, longQuestions, seedBank } from './helpers/long-bank';

// A very long prompt with a tall Picture, on a 1280 × 720 projector: in every
// Game Mode the buttons the teacher needs stay on screen and clickable, with
// nothing scrolled.

const projector = { width: 1280, height: 720 };

async function teacherWith(browser: Browser, questions: object[] = longQuestions): Promise<Page> {
  const teacher = await (await browser.newContext({ viewport: projector })).newPage();
  await seedBank(teacher, questions);
  await teacher.goto('/games');
  return teacher;
}

async function host(teacher: Page, mode: 'Champion' | 'Peril!' | 'Classic' | 'Castles', devices: boolean) {
  await teacher.getByRole('button', { name: mode, exact: true }).click();
  const toggle = teacher.getByRole('switch', { name: 'Use student devices' });
  if (devices) await toggle.check();
  else await toggle.uncheck();
  await teacher.getByRole('link', { name: new RegExp(`Host ${mode}`) }).click();
}

test('Classic: Show the answer and Next stay on screen under a long question with a tall picture', async ({ browser }, info) => {
  const teacher = await teacherWith(browser);
  await host(teacher, 'Classic', false);
  await teacher.getByRole('button', { name: /^Add all \d+/ }).click();
  await teacher.getByRole('button', { name: /Open the game/ }).click();
  await teacher.getByRole('button', { name: 'Start' }).click();

  await expect(teacher.getByTestId('countdown')).toBeVisible();
  await expect(teacher.locator('.prompt img')).toBeVisible({ timeout: 10_000 });
  const bar = teacher.getByTestId('action-bar');
  await teacher.screenshot({ path: info.outputPath('classic.png') });
  await expectOnScreenAndClick(teacher, bar.getByRole('button', { name: /Show the answer/ }));
  await expect(teacher.getByLabel('right answer')).toBeVisible();
  await expectOnScreenAndClick(teacher, bar.getByRole('button', { name: /Next question/ }));

  // The Short Answer after it: still on screen, and the answer shows in words.
  await expect(teacher.locator('.prompt img')).toBeVisible({ timeout: 10_000 });
  await expectOnScreenAndClick(teacher, bar.getByRole('button', { name: /Show the answer/ }));
  await expect(teacher.getByText(/rectangle/).first()).toBeVisible();
});

test('Champion: Show the question and the teacher’s Right / Wrong stay on screen', async ({ browser }, info) => {
  const teacher = await teacherWith(browser, [longQuestions[1]]);
  await host(teacher, 'Champion', false);
  await teacher.getByRole('button', { name: /^Add all/ }).click();
  await teacher.getByRole('button', { name: /Open the game/ }).click();
  await teacher.getByLabel('First champion’s name').fill('Ana');
  await teacher.getByRole('button', { name: 'Start' }).click();
  await teacher.getByRole('button', { name: /Begin/ }).click();

  const bar = teacher.getByTestId('action-bar');
  await expectOnScreenAndClick(teacher, bar.getByRole('button', { name: /^Show the class/ }));
  await expect(teacher.locator('.question img')).toBeVisible({ timeout: 10_000 });
  await teacher.screenshot({ path: info.outputPath('champion.png') });
  // The class said it aloud; the teacher marks what most of them said.
  await expectOnScreenAndClick(teacher, bar.getByRole('button', { name: /Right/ }));
  await expect(teacher.getByRole('heading', { name: 'Ana, you can look now!' })).toBeVisible();
  await expectOnScreenAndClick(teacher, bar.getByRole('button', { name: /Show Ana the question/ }));
  await expect(teacher.locator('.question img')).toBeVisible();
  await expectOnScreenAndClick(teacher, bar.getByRole('button', { name: /Right/ }));
  await expect(teacher.locator('.verdict')).toBeVisible({ timeout: 10_000 });
  await expect(bar.getByRole('button').last()).toBeVisible();
});

test('Peril!: Arm buzzers and Next stay on screen', async ({ browser }, info) => {
  // One Tile, so the test knows which question it opens.
  const teacher = await teacherWith(browser, [longQuestions[0]]);
  await host(teacher, 'Peril!', true);
  await teacher.getByRole('radio', { name: 'Solo' }).click();
  await teacher.getByLabel('Column 1 title').fill('Fields');
  await teacher.getByRole('button', { name: /^Add all \d+/ }).click();
  await teacher.getByRole('button', { name: /Open the lobby/ }).click();
  await expect(teacher.locator('.lobby .status')).toHaveCount(0, { timeout: 30_000 });
  const pin = (await teacher.locator('.pin strong').textContent())!.replace(/\D/g, '');

  const ana = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await ana.goto(`/join?code=${pin}`);
  await ana.getByLabel('Your name').fill('Ana');
  await ana.getByRole('button', { name: 'Join' }).click();
  await expect(ana.getByRole('heading', { name: 'You’re in!' })).toBeVisible({ timeout: 30_000 });
  await teacher.getByRole('button', { name: 'Start' }).click();

  await teacher.getByRole('button', { name: /^Fields for \d+/ }).first().click();
  await expect(teacher.locator('.prompt img')).toBeVisible({ timeout: 10_000 });
  const bar = teacher.getByTestId('action-bar');
  await teacher.screenshot({ path: info.outputPath('peril.png') });
  await expectOnScreenAndClick(teacher, bar.getByRole('button', { name: 'Arm buzzers' }));
  await ana.getByRole('button', { name: 'BUZZ!' }).click();
  await ana.getByRole('button', { name: /^[A-D]: 60 metres$/ }).click();
  await expectOnScreenAndClick(teacher, bar.getByRole('button', { name: /Next/ }));
});

test('Castles: the card fits the stage and its answer buttons stay on screen', async ({ browser }, info) => {
  const teacher = await teacherWith(browser);
  await host(teacher, 'Castles', false);
  await teacher.getByRole('button', { name: /^Add all \d+/ }).click();
  await teacher.getByLabel('Number of teams').fill('2');
  await teacher.getByRole('button', { name: /Open the game/ }).click();
  await teacher.getByRole('button', { name: 'Start' }).click();

  await expect(teacher.getByRole('heading', { name: /’s turn$/ })).toBeVisible({ timeout: 15_000 });
  const card = teacher.getByTestId('question-card');
  await expect(card.locator('.prompt img')).toBeVisible({ timeout: 10_000 });
  await teacher.screenshot({ path: info.outputPath('castles.png') });
  const box = (await card.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(projector.height);

  // Whichever question came up, its answer control is on screen.
  const choice = card.getByRole('button', { name: /^A: / });
  const right = card.getByRole('button', { name: /Right/ });
  const check = card.getByRole('button', { name: /Check/ });
  await expect(choice.or(right).or(check).first()).toBeVisible();
  if (await choice.count()) await expectOnScreenAndClick(teacher, choice);
  else if (await right.count()) await expectOnScreenAndClick(teacher, right);
  else {
    await card.getByRole('textbox').fill('60');
    await expectOnScreenAndClick(teacher, check);
  }
  await expect(teacher.getByText(/Click a castle|Steal!|Crossed out/).first()).toBeVisible();
});
