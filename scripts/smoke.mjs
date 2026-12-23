/**
 * Browser smoke test: opens every item of every lens (without optional components, then with all of them)
 * and every Theory section, then again on a 360 px phone and a 960 px screen, and fails on any console error
 * or page error, or if the page is wider than its screen. Screenshots go to SHOTS if set.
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
for (const href of engines.filter((h) => !h.startsWith('#/theory') && !h.startsWith('#/compare'))) {
  for (const options of [false, true]) {
    await page.evaluate((h) => { location.hash = h; }, href);
    await page.waitForTimeout(300);
    const add = page.locator('nav.items button.add');
    if (options) {
      if ((await add.count()) === 0) break; // this engine has no optional component
      while ((await add.count()) > 0) await add.first().click();
    }
    // every tab, and in Learn every lens under it
    const views = [];
    for (const tab of [0, 1, 2]) for (const sub of tab ? [-1] : [0, 1]) views.push([tab, sub]);
    for (const [tab, sub] of views) {
      const t = page.locator('.lenses.tabs button').nth(tab);
      if ((await t.getAttribute('aria-disabled')) === 'true') continue;
      await t.click();
      if (sub >= 0) await page.locator('.lenses.sub button').nth(sub).click();
      await page.waitForTimeout(150);
      const items = page.locator('nav.items button:not(.add):not(.remove)');
      const chips = await items.count();
      for (let c = 0; c < chips; c++) {
        await items.nth(c).click();
        const h = await page.evaluate(() => location.hash);
        routes.push(options ? h : h.split('?')[0]);
      }
    }
  }
}
// every engine route again in the real cycle
routes.push(...routes.map((r) => `${r}${r.includes('?') ? '&' : '?'}cycle=real`));
// the engines that fly, in flight away from their design point
routes.push(...routes.filter((r) => /^#\/turbo(jet|fan|prop)\//.test(r)).map((r) => `${r}${r.includes('?') ? '&' : '?'}${r.includes('ab=1') ? '' : 'ab=0&'}fly&fly.M0=0.8`));
await page.evaluate(() => { location.hash = '#/theory'; });
await page.waitForSelector('.toc a');
routes.push(...(await page.locator('.toc a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))));
// Compare: each lens, with every engine and with the afterburners on
for (const l of ['map', 'mach', 'eta']) routes.push(`#/compare/${l}`, `#/compare/${l}?M0=2.5&turbojet.ab=1&turbofan.mix=1&turbofan.ab=1`, `#/compare/${l}?cycle=real`, `#/compare/${l}?cycle=real&M0=2.5&turbojet.ab=1&turbofan.mix=1&turbofan.ab=1`);

let n = 0;
for (const r of routes) {
  await page.evaluate((h) => { location.hash = h; }, r);
  await page.waitForTimeout(r.includes('theory') || r.includes('compare') ? 250 : 350);
  const title = await page.evaluate(() => (location.hash.startsWith('#/compare') ? document.querySelector('.compare h2')?.textContent && document.querySelector('.chart svg path') && 'ok' : document.querySelector('.card h3')?.textContent ?? document.querySelector('.theory h1')?.textContent));
  if (!title) errors.push(`${r}: nothing rendered`);
  // each axis's tick labels read apart (no "2, 2"); an axis is a run of ticks on one line going one way
  const dup = await page.evaluate(() => [...document.querySelectorAll('svg')].flatMap((svg) => {
    const runs = [];
    let cur = null;
    for (const t of svg.querySelectorAll('text.tick')) {
      const y = t.getAttribute('text-anchor') === 'end', line = (y ? 'y' : 'x') + t.getAttribute(y ? 'x' : 'y'), at = +t.getAttribute(y ? 'y' : 'x');
      // y ticks go up (smaller y), x ticks go right
      if (!cur || cur.line !== line || (y ? at >= cur.at : at <= cur.at)) runs.push((cur = { line, labels: [] }));
      cur.at = at; cur.labels.push(t.textContent);
    }
    return runs.map((r) => r.labels).filter((l) => new Set(l).size < l.length).map((l) => l.join(', '));
  }));
  for (const d of dup) errors.push(`${r}: repeated tick labels ${d}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${r.replace(/[#/]/g, '_')}.png` });
  n++;
}

// phone pass: the same routes on a small touch screen must never be wider than the screen
const phone = await (await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true })).newPage();
phone.on('pageerror', (e) => errors.push(`phone pageerror: ${e.message}`));
phone.on('console', (m) => m.type() === 'error' && errors.push(`phone console: ${m.text()}`));
await phone.goto(`${BASE}/${routes[0]}`);
await phone.waitForSelector('canvas', { timeout: 20000 });
for (const r of routes) {
  await phone.evaluate((h) => { location.hash = h; }, r);
  await phone.waitForTimeout(150);
  const w = await phone.evaluate(() => document.documentElement.scrollWidth);
  if (w > 360) errors.push(`${r}: ${w} px wide on a 360 px phone`);
}
// mid-width pass: a small laptop or a tablet in landscape, above the phone layout
const mid = await (await browser.newContext({ viewport: { width: 960, height: 720 } })).newPage();
mid.on('pageerror', (e) => errors.push(`960 pageerror: ${e.message}`));
await mid.goto(`${BASE}/${routes[0]}`);
await mid.waitForSelector('canvas', { timeout: 20000 });
for (const r of routes) {
  await mid.evaluate((h) => { location.hash = h; }, r);
  await mid.waitForTimeout(100);
  const w = await mid.evaluate(() => document.documentElement.scrollWidth);
  if (w > 960) errors.push(`${r}: ${w} px wide on a 960 px screen`);
}
// imperial pass: every route renders in imperial units, with no NaN and no console error
const imp = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
imp.on('pageerror', (e) => errors.push(`imperial pageerror: ${e.message}`));
imp.on('console', (m) => m.type() === 'error' && errors.push(`imperial console: ${m.text()}`));
await imp.addInitScript(() => localStorage.setItem('ps.units', 'imp'));
await imp.goto(`${BASE}/${routes[0]}`);
await imp.waitForSelector('canvas', { timeout: 20000 });
for (const r of routes) {
  await imp.evaluate((h) => { location.hash = h; }, r);
  await imp.waitForTimeout(100);
  const text = await imp.evaluate(() => document.body.innerText);
  if (/NaN|undefined/.test(text)) errors.push(`${r}: NaN or undefined in imperial`);
  // nothing shown in SI, except the sources, quoted as they are written
  const shownText = await imp.evaluate(() => {
    const b = document.body.cloneNode(true);
    b.querySelectorAll('.refs, .katex-mathml').forEach((x) => x.remove());
    return b.textContent;
  });
  const si = shownText.match(/\d[\s\u00a0]*(K|km|m\/s|kN|N·s\/kg|kg\/s|kg\/h|J\/\(kg·K\)|kJ\/kg|MJ\/kg|mg\/\(N·s\))(?![\w/])/);
  if (si) errors.push(`${r}: "${si[0]}" shown in SI in imperial`);
}
await browser.close();
console.log(`${n} routes opened`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('no console errors');
