import { expect, type Locator, type Page } from '@playwright/test';

/**
 * A bank built to overflow the screen: every question has a very long prompt
 * and a tall Picture. Seeded straight into this browser's storage (the bank
 * into local storage, the Picture into IndexedDB) so the tests start fast.
 */

export const LONG_BANK_ID = 'long-bank';
const PICTURE = 'tall-picture-for-tests';

const words =
  'A farmer has a rectangular field beside a straight river. She wants to fence the three sides away from the river with 240 metres of fencing, ' +
  'and she wants the fenced area to be as large as possible. The picture shows the field from above, with the river along the top edge. ';
export const LONG_PROMPT = `${words.repeat(4)}How wide should the field be?`;

const prompt = (text: string) => [
  { type: 'paragraph', content: [{ type: 'text', text }] },
  { type: 'block-image', asset: PICTURE, alt: 'A tall diagram of the field' },
];

export const longQuestions = [
  {
    id: 'long-mc',
    prompt: `${LONG_PROMPT}\n[A tall diagram of the field]`,
    choices: ['60 metres', '80 metres', '120 metres', '240 metres'],
    correct: 0,
    rich: { prompt: prompt(LONG_PROMPT), choices: [] },
  },
  {
    id: 'long-short',
    kind: 'short',
    prompt: `${LONG_PROMPT} Name the shape.\n[A tall diagram of the field]`,
    choices: [],
    correct: -1,
    accepted: ['rectangle', 'oblong'],
    rich: { prompt: prompt(`${LONG_PROMPT} Name the shape.`), choices: [] },
  },
  {
    id: 'long-number',
    kind: 'number',
    prompt: `${LONG_PROMPT} Give the width in metres.\n[A tall diagram of the field]`,
    choices: [],
    correct: -1,
    numbers: [{ value: 60, margin: 0.5 }],
    rich: { prompt: prompt(`${LONG_PROMPT} Give the width in metres.`), choices: [] },
  },
];

/** Plain short questions for the phone tests: one of each Answer Kind, no Pictures. */
export const kindQuestions = [
  { id: 'q-short', kind: 'short', prompt: 'What is the capital of France?', choices: [], correct: -1, accepted: ['Paris'] },
  { id: 'q-number', kind: 'number', prompt: 'What is 3 ÷ 4?', choices: [], correct: -1, numbers: [{ value: 0.75 }] },
];

/** Replaces the teacher's banks with one bank and stores the tall Picture. */
export async function seedBank(page: Page, questions: object[] = longQuestions, title = 'Long questions') {
  await page.goto('/');
  await page.evaluate(
    async ({ bank, picture }) => {
      // A 300 × 1400 picture, much taller than any screen.
      const canvas = document.createElement('canvas');
      canvas.width = 300;
      canvas.height = 1400;
      const g = canvas.getContext('2d')!;
      const fill = g.createLinearGradient(0, 0, 0, 1400);
      fill.addColorStop(0, '#3b82f6');
      fill.addColorStop(1, '#22c55e');
      g.fillStyle = fill;
      g.fillRect(0, 0, 300, 1400);
      const blob: Blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'));
      const bytes = await blob.arrayBuffer();
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('classgauntlet', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('pictures', { keyPath: 'hash' });
        request.onsuccess = () => {
          const tx = request.result.transaction('pictures', 'readwrite');
          tx.objectStore('pictures').put({ hash: picture, type: 'image/png', bytes });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
        request.onerror = () => reject(request.error);
      });
      localStorage.setItem('classgauntlet:sets', JSON.stringify([bank]));
    },
    { bank: { id: LONG_BANK_ID, title, questions, updatedAt: Date.now() }, picture: PICTURE },
  );
}

/**
 * The control is on screen as it is, with nothing scrolled, and nothing covers
 * its middle; then it is clicked.
 */
export async function expectOnScreenAndClick(page: Page, control: Locator) {
  await expect(control).toBeVisible();
  const box = (await control.boundingBox())!;
  const view = page.viewportSize()!;
  expect(box.y, 'top of the control is on screen').toBeGreaterThanOrEqual(0);
  expect(box.y + box.height, 'bottom of the control is on screen').toBeLessThanOrEqual(view.height + 0.5);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(view.width + 0.5);
  const uncovered = await control.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!hit && (el === hit || el.contains(hit));
  });
  expect(uncovered, 'nothing covers the control').toBe(true);
  // A plain click, no scrolling: Playwright would scroll first, so click at the point.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}
