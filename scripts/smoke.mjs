/**
 * Browser smoke test: opens every item of every lens (with the engine's options off, then all on)
 * and every Theory section, and fails on any console error or page error. Screenshots go to SHOTS if set.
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

// walk the UI itself (works on the dev server and on the production build): engine tabs → lens tabs → chips
const routes = [];
const engines = await page.locator('nav.engines a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
for (const href of engines.filter((h) => !h.startsWith('#/theory'))) {
  for (const options of [false, true]) {
    await page.evaluate((h) => { location.hash = h; }, href);
    await page.waitForTimeout(300);
    const off = page.locator('.opt-switch[aria-checked="false"]');
    if (options) {
      if ((await off.count()) === 0) break; // this engine has no option to switch on
      while ((await off.count()) > 0) await off.first().click();
    }
    const lenses = await page.locator('.lenses button').count();
    for (let l = 0; l < lenses; l++) {
      await page.locator('.lenses button').nth(l).click();
      await page.waitForTimeout(150);
      const chips = await page.locator('nav.items button').count();
      for (let c = 0; c < chips; c++) {
        await page.locator('nav.items button').nth(c).click();
        const h = await page.evaluate(() => location.hash);
        routes.push(options ? h : h.split('?')[0]);
      }
    }
  }
}
await page.evaluate(() => { location.hash = '#/theory'; });
await page.waitForSelector('.toc a');
routes.push(...(await page.locator('.toc a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))));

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
