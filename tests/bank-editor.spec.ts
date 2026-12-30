import { expect, test } from '@playwright/test';

test('a new bank: name it, write a question in the pop-up, edit it, filter by topic, undo a delete', async ({ page }) => {
  await page.goto('/banks');
  await page.getByRole('button', { name: 'New bank' }).first().click();
  await page.getByLabel('Bank title').fill('Fractions');
  await page.getByRole('button', { name: 'New question' }).first().click();

  const dialog = page.getByRole('dialog', { name: 'New question' });
  await dialog.getByLabel('Topics').fill('adding');
  await dialog.getByLabel('Topics').press('Enter');
  await dialog.getByLabel('Question', { exact: true }).fill('What is 1/2 + 1/4?');
  await dialog.getByLabel('Answer A', { exact: true }).fill('3/4');
  await dialog.getByLabel('Answer B', { exact: true }).fill('2/6');
  await dialog.getByRole('button', { name: 'Save question' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Fill in every answer, or remove the empty one.');
  await dialog.getByRole('button', { name: 'Remove answer C' }).click();
  await dialog.getByRole('button', { name: 'Save question' }).click();
  await expect(dialog).toHaveCount(0);

  const card = page.getByRole('button', { name: 'Edit question: What is 1/2 + 1/4?' });
  await card.click();
  const edit = page.getByRole('dialog', { name: 'Edit question' });
  await edit.getByRole('button', { name: 'B is the right answer' }).click();
  await edit.getByLabel('Question', { exact: true }).press('ControlOrMeta+Enter');
  await expect(edit).toHaveCount(0);
  await expect(page.locator('.choices .right')).toHaveText('B. 2/6');

  // The filter beside the search, and the outline, narrow the list to a Topic.
  await page.getByRole('button', { name: 'Filter' }).click();
  await page.getByRole('dialog', { name: 'Topic filter' }).getByLabel('adding').check();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /^adding/ })).toHaveAttribute('aria-pressed', 'true');

  // Deleting can be undone with Cmd/Ctrl+Z.
  await card.hover();
  await page.getByRole('button', { name: 'Delete: What is 1/2 + 1/4?' }).click();
  await expect(card).toHaveCount(0);
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('ControlOrMeta+z');
  await expect(card).toBeVisible();

  // The editor fits the window: the page itself never scrolls.
  const scrolls = await page.evaluate(() => document.scrollingElement!.scrollHeight > window.innerHeight);
  expect(scrolls).toBe(false);

  await page.goto('/banks');
  await expect(page.locator('.card', { hasText: 'Fractions' })).toContainText('1 question');
  await expect(page.locator('.card', { hasText: 'Fractions' })).toContainText('adding');
});

test('a Short Answer and a Number Answer, written in the pop-up, save with their answers', async ({ page }) => {
  await page.goto('/banks');
  await page.getByRole('button', { name: 'New bank' }).first().click();
  await page.getByLabel('Bank title').fill('Typed answers');

  // Short Answer: the right choice becomes the first Accepted Answer.
  await page.getByRole('button', { name: 'New question' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'New question' });
  await dialog.getByLabel('Question', { exact: true }).fill('Who wrote the Declaration of Independence?');
  await dialog.getByLabel('Answer A', { exact: true }).fill('Thomas Jefferson');
  await dialog.getByRole('radio', { name: 'Short Answer' }).click();
  await expect(dialog.getByRole('radio', { name: 'Short Answer' })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog.getByLabel('Accepted Answer 1', { exact: true })).toHaveValue('Thomas Jefferson');
  await dialog.getByRole('button', { name: 'Add Accepted Answer' }).click();
  await expect(dialog.getByLabel('Accepted Answer 2', { exact: true })).toBeFocused();
  await page.keyboard.type('Jefferson');
  await dialog.getByRole('button', { name: 'Save question' }).click();
  await expect(dialog).toHaveCount(0);
  const short = page.locator('.card', { hasText: 'Who wrote the Declaration' });
  await expect(short).toContainText('Short Answer');
  await expect(short.locator('.choices .right')).toHaveText('Thomas Jefferson (or Jefferson)');

  // Number Answer: a fraction is read as its value, and a Margin is optional.
  await page.getByRole('button', { name: 'New question' }).first().click();
  await dialog.getByLabel('Question', { exact: true }).fill('What is 1/2 + 1/4?');
  await dialog.getByRole('radio', { name: 'Number Answer' }).click();
  await dialog.getByLabel('Correct number', { exact: true }).fill('three quarters');
  await dialog.getByRole('button', { name: 'Save question' }).click();
  await expect(dialog.getByRole('alert')).toContainText('“three quarters” isn’t a number.');
  await dialog.getByLabel('Correct number', { exact: true }).fill('3/4');
  await expect(dialog).toContainText('Right when it’s 0.75');
  await dialog.getByLabel('Margin', { exact: true }).fill('0.01');
  await dialog.getByRole('button', { name: 'Save question' }).click();
  await expect(dialog).toHaveCount(0);
  const number = page.locator('.card', { hasText: 'What is 1/2 + 1/4?' });
  await expect(number).toContainText('Number Answer');
  await expect(number.locator('.choices .right')).toHaveText('0.75 (± 0.01)');

  // Both are saved in the library, and open again as they were.
  await page.reload();
  await page.getByRole('button', { name: 'Edit question: What is 1/2 + 1/4?' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit question' });
  await expect(edit.getByRole('radio', { name: 'Number Answer' })).toHaveAttribute('aria-checked', 'true');
  await expect(edit.getByLabel('Correct number', { exact: true })).toHaveValue('0.75');
  await expect(edit.getByLabel('Margin', { exact: true })).toHaveValue('0.01');
  await edit.getByRole('button', { name: 'Cancel' }).click();
  await expect(edit).toHaveCount(0);
  const saved = await page.evaluate(() => {
    const banks = JSON.parse(localStorage.getItem('classgauntlet:sets') ?? '[]') as { title: string; questions: unknown[] }[];
    return banks.find((b) => b.title === 'Typed answers')?.questions;
  });
  expect(saved).toEqual([
    expect.objectContaining({ kind: 'short', choices: [], correct: -1, accepted: ['Thomas Jefferson', 'Jefferson'] }),
    expect.objectContaining({ kind: 'number', choices: [], correct: -1, numbers: [{ value: 0.75, margin: 0.01 }] }),
  ]);
});
