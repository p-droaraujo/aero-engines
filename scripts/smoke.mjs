/**
 * Browser smoke test (definition of done, item 13): opens every item of every lens and every
 * Theory section, and fails on any console error or page error. Screenshots go to SHOTS if set.
 * Usage: BASE=http://127.0.0.1:5173 CHROME=/path/to/chrome node scripts/smoke.mjs
 */
import { chromium } from 'playwright-core';

const BASE = process.env.BASE ?? 'http://127.0.0.1:5173';
const SHOTS = process.env.SHOTS;
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));

await page.goto(`${BASE}/#/ramjet/anatomy/overview`);
await page.waitForSelector('canvas', { timeout: 20000 });
await page.waitForTimeout(800);

const routes = await page.evaluate(async () => {
  const { ENGINES, ENGINE_ORDER, THEORY } = await import('/src/content/index.ts');
  const out = [];
  for (const id of ENGINE_ORDER) for (const l of ENGINES[id].lenses) for (const it of l.items) out.push(`#/${id}/${l.id}/${it.id}`);
  for (const s of THEORY) out.push(`#/theory/${s.id}`);
  out.push('#/theory/symbols', '#/theory/sources');
  return out;
});

let n = 0;
for (const r of routes) {
  await page.evaluate((h) => { location.hash = h; }, r);
  await page.waitForTimeout(r.includes('theory') ? 250 : 350);
  const title = await page.evaluate(() => document.querySelector('.card h3')?.textContent ?? document.querySelector('.theory h1')?.textContent);
  if (!title) errors.push(`${r}: nothing rendered`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${r.replace(/[#/]/g, '_')}.png` });
  n++;
}
await browser.close();
console.log(`${n} routes opened`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('no console errors');
