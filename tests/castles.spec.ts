import { expect, test, type Browser, type Page } from '@playwright/test';

/** The right answer to each sample question this test plays. */
const answers: Record<string, string> = { '−6 + 14 = ?': '8', '9 − 15 = ?': '−6' };

async function joinAs(browser: Browser, pin: string, nickname: string): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await page.goto(`/join?code=${pin}`);
  await page.getByLabel('Your name').fill(nickname);
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.getByRole('heading', { name: 'Build your castle' })).toBeVisible({ timeout: 30_000 });
  return page;
}

async function chooseQuestions(teacher: Page) {
  await teacher.getByRole('button', { name: /^−6 \+ 14 = \?/ }).click();
  await teacher.getByRole('button', { name: /^9 − 15 = \?/ }).click({ modifiers: ['ControlOrMeta'] });
  await teacher.getByRole('button', { name: 'Add the 2 selected questions' }).first().click();
  await expect(teacher.getByText('2 questions', { exact: true })).toBeVisible();
  await teacher.getByLabel('Number of teams').fill('2');
}

test('Castles on student devices: design a castle, answer, knock it down, last castle standing, History', async ({ browser }) => {
  const teacher = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await teacher.goto('/games');
  await teacher.getByRole('button', { name: 'Castles', exact: true }).click();
  await teacher.getByRole('link', { name: /Host Castles/ }).click();
  await chooseQuestions(teacher);
  await teacher.getByRole('button', { name: /Open the lobby/ }).click();
  await expect(teacher.locator('.lobby .status')).toHaveCount(0, { timeout: 30_000 });
  const pin = (await teacher.locator('.pin strong').textContent())!.replace(/\D/g, '');

  // One right answer destroys a Castle, so the game ends quickly.
  await teacher.getByRole('button', { name: 'Settings' }).click();
  await teacher.getByLabel('Right answers to destroy a Castle').fill('1');
  await teacher.getByRole('button', { name: 'Save' }).click();

  const ana = await joinAs(browser, pin, 'Ana');
  const ben = await joinAs(browser, pin, 'Ben');
  await ana.getByLabel('Castle name').fill('Ana Fort');
  await ana.getByRole('button', { name: 'Rename' }).click();
  await ana.getByRole('tab', { name: 'Left tower' }).click();
  await ana.getByRole('button', { name: 'Next shape' }).click();
  // Ana's design reaches the projector.
  await expect(teacher.getByRole('group', { name: 'Ana Fort' }).getByLabel('Castle name')).toHaveValue('Ana Fort');

  await teacher.getByRole('button', { name: 'Start' }).click();
  // The castles go up on the big screen first; phones wait for the horn.
  await expect(ana.getByRole('heading', { name: 'Building the castles…' })).toBeVisible();
  await expect(ana.getByRole('heading', { name: 'Building the castles…' })).toBeHidden({ timeout: 10_000 });
  // The Countdown, then the question on the phones of the Team whose turn it is.
  await expect(ana.getByText('Next question in')).toBeVisible();
  const first = await Promise.race([
    ana.getByText('Your turn!').waitFor({ timeout: 15_000 }).then(() => ana),
    ben.getByText('Your turn!').waitFor({ timeout: 15_000 }).then(() => ben),
  ]);
  await expect(first.getByText('Your turn!')).toBeVisible();
  await teacher.getByRole('button', { name: 'Add 30 seconds' }).click();

  const prompt = (await first.locator('.prompt').textContent())!.trim();
  await first.getByRole('button', { name: new RegExp(`^[A-D]: ${answers[prompt]}$`) }).click();
  await expect(first.getByText(/You got it!/)).toBeVisible();
  await first.locator('.target').filter({ hasText: 'bricks' }).first().click();

  // The cannon fires, the ball lands, the castle falls.
  await expect(teacher.getByRole('heading', { name: /castle has fallen!/ })).toBeVisible({ timeout: 10_000 });
  await teacher.getByRole('button', { name: 'Next turn ▸' }).click();
  await expect(teacher.getByRole('heading', { name: 'The last castle standing!' })).toBeVisible();
  await expect(first.getByText('#1')).toBeVisible();
  await teacher.getByRole('button', { name: 'Finish and save to History' }).click();
  await expect(teacher.getByRole('heading', { name: 'The siege is over' })).toBeVisible();
  await expect(ana.getByText('Thanks for playing!')).toBeVisible();
  await teacher.getByRole('link', { name: 'Back to games' }).click();
  await expect(teacher).toHaveURL(/\/games$/);

  await teacher.goto('/history');
  await expect(teacher.getByText('Castles', { exact: true })).toBeVisible();
});

test('Castles with no student devices: the teacher taps the choice the Team said, taps the target or a Shield, and ends the game', async ({ page: teacher }) => {
  await teacher.setViewportSize({ width: 1440, height: 900 });
  await teacher.goto('/games');
  await teacher.getByRole('button', { name: 'Castles', exact: true }).click();
  await teacher.getByRole('switch', { name: 'Use student devices' }).uncheck();
  await teacher.getByRole('link', { name: /Host Castles/ }).click();
  await chooseQuestions(teacher);
  await teacher.getByRole('button', { name: /Open the game/ }).click();

  await expect(teacher.getByText(/Teams come up together/)).toBeVisible();
  // Every team builds on the one screen, each in its own card.
  await teacher.getByRole('button', { name: 'Next top' }).first().click();
  await teacher.getByRole('button', { name: 'Start' }).click();

  // The first team misses; the other steals it and attacks.
  // The castles go up first; the first question comes with the horn.
  await expect(teacher.getByRole('heading', { name: 'The castles are going up…' })).toBeVisible();
  await expect(teacher.getByRole('heading', { name: /’s turn$/ })).toBeVisible({ timeout: 10_000 });
  // The Countdown, then the question; the teacher taps the choice the Team said and the game checks it.
  await expect(teacher.getByTestId('countdown')).toBeVisible();
  await expect(teacher.getByTestId('question-card').locator('.prompt')).toBeVisible({ timeout: 10_000 });
  const card = teacher.getByTestId('question-card');
  const prompt = (await card.locator('.prompt').textContent())!.trim();
  const right = new RegExp(`^[A-D]: ${answers[prompt]}$`);
  const labels = await card.getByRole('button', { name: /^[A-D]: / }).evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? ''));
  await card.getByRole('button', { name: labels.find((label) => !right.test(label))!, exact: true }).click();
  await expect(card.getByText('Steal! 1 brick if right')).toBeVisible();
  await expect(card.getByText('Crossed out')).toBeVisible();
  await card.getByRole('button', { name: right }).click();
  await expect(teacher.getByText(/Click a castle to loose an arrow \(1 brick\)/)).toBeVisible();
  await teacher.getByRole('button', { name: /^Attack / }).first().click();
  await expect(teacher.getByRole('heading', { name: /knocked a brick out of/ })).toBeVisible({ timeout: 10_000 });

  // Next turn: a right answer, and the team raises its Shield.
  await teacher.getByRole('button', { name: 'Next turn ▸' }).click();
  // → skips the Countdown; B, the keyboard's way to tap a choice, answers.
  await expect(teacher.getByTestId('countdown')).toBeVisible();
  await teacher.keyboard.press('ArrowRight');
  const next = (await card.locator('.prompt').textContent())!.trim();
  const key = (await card.getByRole('button', { name: new RegExp(`^[A-D]: ${answers[next]}$`) }).getAttribute('aria-label'))!.slice(0, 1).toLowerCase();
  await teacher.keyboard.press(key);
  await teacher.getByRole('button', { name: /Raise .*Shield/ }).click();
  await expect(teacher.getByRole('heading', { name: /raised a Shield!/ })).toBeVisible();

  await teacher.getByRole('button', { name: 'Menu' }).click();
  await teacher.getByRole('button', { name: 'End the game' }).click();
  await expect(teacher.getByRole('heading', { name: 'The siege is over' })).toBeVisible();
  await teacher.getByRole('link', { name: 'Back to games' }).click();
  await expect(teacher).toHaveURL(/\/games$/);
});
