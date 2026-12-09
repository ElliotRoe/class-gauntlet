// @ts-nocheck: a standalone Node script, not app code.
// Writes static/og-image.png (1200×630), the picture links to Class Gauntlet
// show when shared: draw-icons.mjs's pixel share scene at 4×, with the name and
// tagline set on its parchment banner in the app's own fonts (no pixel fonts,
// STYLE.md §1). Run draw-icons.mjs first. Uses Playwright's Chromium.
//   node src/lib/art/brand/tools/draw-icons.mjs && node src/lib/art/brand/tools/share-image.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
const scene = fs.readFileSync(path.join(os.tmpdir(), 'class-gauntlet-share-scene.png')).toString('base64');
const font = (f) => fs.readFileSync(path.join(ROOT, 'static/fonts', f)).toString('base64');

// The banner spans art pixels 136–290 × 48–104; at 4×, plus the 1 px band on top.
const html = `<!doctype html><html><head><style>
@font-face { font-family: 'Pirata One'; src: url(data:font/woff2;base64,${font('pirata-one.woff2')}); }
@font-face { font-family: 'Literata'; src: url(data:font/woff2;base64,${font('literata-latin.woff2')}); font-weight: 400 700; }
html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: linear-gradient(#79cdec 50%, #40733d 50%); }
img { position: absolute; left: 0; top: 1px; image-rendering: pixelated; }
.words { position: absolute; left: ${136 * 4}px; top: ${48 * 4 + 1}px; width: ${155 * 4}px; height: ${57 * 4}px; display: grid; place-content: center; text-align: center; color: #332a24; }
h1 { font: 400 112px/0.95 'Pirata One', serif; margin: 0; }
p { font: 500 30px/1.25 'Literata', serif; margin: 12px 0 0; color: #4e3b2f; text-wrap: balance; }
</style></head><body>
<img src="data:image/png;base64,${scene}" width="1200" height="628" alt="">
<div class="words"><h1>Class Gauntlet</h1><p>The review game where nobody gets knocked out</p></div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: path.join(ROOT, 'static/og-image.png') });
await browser.close();
console.log('wrote static/og-image.png');
