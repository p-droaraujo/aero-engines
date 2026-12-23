/**
 * Interaction checks in a real browser (definition of done, items 2, 4, 5):
 * 3D picking, T–s picking, keyboard, URL state, back button, last place, CSV, theme, glossary hover.
 *   BASE=http://127.0.0.1:4173 CHROME=… node scripts/interact.mjs
 */
import { chromium } from 'playwright-core';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4173';
const SHOTS = process.env.SHOTS;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
let failed = false;
const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); if (!ok) failed = true; };
const title = () => page.locator('.card h3').textContent();
const hash = () => page.evaluate(() => location.hash);

// open a part item: the core is exploded a little and the casing is hidden, so parts can be clicked
await page.goto(`${BASE}/#/turbojet/anatomy/burner`);
await page.waitForSelector('canvas');
await page.waitForTimeout(2500);

// 3D picking: click just below the compressor callout's anchor point (its leader dot)
const dots = await page.locator('.overlay circle.dot').evaluateAll((els) => els.map((e) => ({ x: +e.getAttribute('cx'), y: +e.getAttribute('cy') })));
const labels = await page.locator('.overlay .label .k').allTextContents();
const ci = labels.indexOf('COMPRESSOR');
const box = await page.locator('canvas').boundingBox();
await page.mouse.click(box.x + dots[ci].x, box.y + dots[ci].y + 6);
await page.waitForTimeout(400);
check((await title()) === 'Compressor', `click on the 3D compressor opens its item (got "${await title()}")`);
check((await hash()).startsWith('#/turbojet/anatomy/comp'), 'the URL follows the pick');

// keyboard
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(200);
check((await title()) === 'Combustor', '→ moves to the next item');
await page.keyboard.press('ArrowLeft');
await page.waitForTimeout(200);
check((await title()) === 'Compressor', '← moves back');

// back button
await page.goBack();
await page.waitForTimeout(300);
check((await hash()).startsWith('#/turbojet/anatomy/burner') && (await title()) === 'Combustor', `browser Back returns to the previous item (got ${await hash()} "${await title()}")`);

// slider → URL (replace, at most once per frame)
const set = async (id, v) => page.evaluate(([id, v]) => {
  const el = document.getElementById(id);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(v));
  el.dispatchEvent(new Event('input', { bubbles: true }));
}, [id, v]);
await set('in-pic', 20);
await page.waitForTimeout(200);
check((await hash()).includes('pic=20'), 'moving πc writes it into the URL');
check((await page.locator('.ctl .hint2').textContent()).startsWith('11 compressor stages'), 'πc = 20 → 11 stages in the note');
await set('in-pic', 1);
await page.waitForTimeout(200);
check((await page.locator('.ctl .hint2').textContent()).startsWith('No compression'), 'πc = 1 → "No compression" (the 2026-12-01 decision)');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/pic1.png` });

// link reproduces the screen; last place reopens
const link = await page.evaluate(() => location.href);
const p2 = await ctx.newPage();
await p2.goto(link);
await p2.waitForTimeout(800);
check((await p2.locator('#in-pic').inputValue()) === '1', 'a copied link reproduces the sliders');
await p2.goto(`${BASE}/`);
await p2.waitForTimeout(800);
check((await p2.evaluate(() => location.hash)).startsWith('#/turbojet/'), 'opening the app without a hash reopens the last place');
await p2.close();

// T–s station picking
await page.goto(`${BASE}/#/turbojet/cycle/compression?M0=2&pic=10&Tt4=1670&h=11`);
await page.waitForTimeout(800);
await page.locator('.inset circle[data-st="4"]').click();
await page.waitForTimeout(300);
check((await title()) === 'Combustion', 'clicking station 4 on the T–s opens Combustion');

// chart panel: the corner grip resizes in both directions; double-click restores
{
  const size = () => page.locator('.inset').evaluate((e) => [e.offsetWidth, e.offsetHeight, e.scrollHeight - e.clientHeight]);
  const [w0, h0] = await size();
  const g = await page.locator('.inset .grip').boundingBox();
  await page.mouse.move(g.x + 10, g.y + 10); await page.mouse.down(); await page.mouse.move(g.x + 110, g.y - 90, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(200);
  const [w1, h1, over] = await size();
  check(w1 > w0 + 50 && h1 > h0 + 50 && over === 0, `chart panel grows in width and height without overflow (${w0}×${h0} → ${w1}×${h1})`);
  await page.locator('.inset .grip').dblclick(); await page.waitForTimeout(200);
  const [w2, h2] = await size();
  check(w2 === w0 && h2 === h0, 'double-click restores the natural size');
}

// side panel: its border drags between a minimum and a maximum, the choice is remembered, and nothing overflows
{
  const w = () => page.locator('aside').evaluate((e) => Math.round(e.getBoundingClientRect().width));
  const drag = async (dx) => {
    const b = await page.locator('.panelgrip').boundingBox();
    const x = b.x + 5, y = b.y + 60;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y, { steps: 8 }); await page.mouse.up();
    await page.waitForTimeout(200);
    return w();
  };
  const w0 = await w(), mid = await drag(-90), max = await drag(-600);
  const [over, inset] = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth,
    document.querySelector('.inset').getBoundingClientRect().right <= document.querySelector('.stage').getBoundingClientRect().right]);
  check(w0 === 360 && mid === 450 && max === 560 && over <= 0 && inset, `the side panel drags wider, up to its maximum (${w0} → ${mid} → ${max})`);
  await page.reload(); await page.waitForSelector('.inset');
  check((await w()) === 560, 'the panel width is remembered');
  await page.setViewportSize({ width: 1000, height: 900 }); await page.waitForTimeout(200);
  const small = await w();
  await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(200);
  check(small === 360 && (await w()) === 560, 'a small window narrows the panel and a large one gives it back');
  const t0 = await title();
  await page.locator('.panelgrip').focus(); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(100);
  check((await w()) === 540 && (await title()) === t0, 'arrow keys on the border resize the panel and leave the item alone');
  await page.locator('.panelgrip').dblclick({ position: { x: 5, y: 60 } }); await page.waitForTimeout(200);
  check((await w()) === 360 && (await drag(300)) === 360, 'double-click restores the natural width, which is also the minimum');
}

// invalid state message
await set('in-M0', 0); await set('in-pic', 1);
await page.waitForTimeout(200);
check((await page.locator('.status').textContent()).includes('at rest'), 'at rest with πc = 1: the status explains it');

// afterburner: an optional component, added and removed from the item chips
await page.goto(`${BASE}/#/turbojet/cycle/compression?M0=2&pic=10&Tt4=1670&h=11`);
await page.waitForTimeout(800);
const chipNames = () => page.locator('nav.items button:not(.remove)').allTextContents();
check((await chipNames()).includes('+ Afterburner') && !(await chipNames()).includes('Afterburning') && (await page.locator('#in-Tt7').count()) === 0, 'without it: a "+ Afterburner" chip, no afterburner item, no Tt7 slider');
await page.locator('nav.items button.add').click();
await page.waitForTimeout(400);
check((await title()) === 'Afterburning' && (await hash()).includes('ab=1') && (await hash()).includes('Tt7=2200'), 'adding it opens its item and writes ab and Tt7 into the URL');
check((await page.locator('#in-Tt7').count()) === 1 && (await page.locator('nav.items .opt button.remove').count()) === 1, 'the Tt7 slider appears and its chip carries a remove button');
check((await page.locator('.inset circle[data-st="7"]').count()) === 1, 'the T–s gains station 7');
await page.locator('nav.items button', { hasText: 'Compression' }).click();
await page.locator('.inset circle[data-st="7"]').click();
await page.waitForTimeout(300);
check((await title()) === 'Afterburning', 'clicking station 7 opens Afterburning');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/afterburning.png` });
await set('in-Tt4', 2000); await set('in-Tt7', 1400);
await page.waitForTimeout(200);
check((await page.locator('.status').textContent()).includes('nothing to heat'), 'Tt7 below the turbine exit: the status explains it');
await set('in-Tt4', 1670); await set('in-Tt7', 2200);
await page.locator('nav.items .opt button.remove').click();
await page.waitForTimeout(400);
check((await title()) === 'Compression' && !(await hash()).includes('Tt7') && (await hash()).includes('ab=0') && (await chipNames()).includes('+ Afterburner'), 'removing it on its item returns to the first item, drops Tt7 and shows "+ Afterburner" again');
await page.goto(`${BASE}/#/turbojet/anatomy/exploded?ab=1`);
await page.waitForTimeout(1200);
if (SHOTS) await page.screenshot({ path: `${SHOTS}/afterburner-exploded.png` });
await page.goto(`${BASE}/#/turbojet/anatomy/ab?ab=1`);
await page.waitForTimeout(1200);
check((await title()) === 'Afterburner', 'the afterburner part has its anatomy item');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/afterburner-part.png` });

// turbofan: the mixer sets α (its slider goes), the afterburner brings the mixer along
await page.goto(`${BASE}/#/turbofan/anatomy/overview?M0=0.8&pic=24&pif=1.8&alpha=5&Tt4=1670&h=11`);
await page.waitForTimeout(900);
await page.locator('nav.items button.add', { hasText: 'Afterburner' }).click();
await page.waitForTimeout(500);
check((await hash()).includes('mix=1') && (await hash()).includes('ab=1') && (await page.locator('#in-alpha').count()) === 0 && (await page.locator('#in-Tt7').count()) === 1,
  'turbofan: adding the afterburner adds the mixer, hides the α slider and shows Tt7');
await page.locator('nav.items button', { hasText: 'Mixer' }).first().click();
await page.waitForTimeout(300);
await page.locator('nav.items .opt button.remove').first().click();
await page.waitForTimeout(500);
check((await hash()).includes('mix=0') && (await hash()).includes('ab=0') && (await page.locator('#in-alpha').count()) === 1, 'removing the mixer removes the afterburner and brings α back');

// glossary hover lights the tooltip
await page.goto(`${BASE}/#/turbojet/anatomy/comp`);
await page.waitForTimeout(800);
await page.locator('.card .term[data-k="rotor"]').hover();
await page.waitForTimeout(250);
check(await page.locator('.tip.on').isVisible(), 'hovering a term shows its definition');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/hover-rotor.png` });

// CSV
const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('footer .btn', { hasText: 'CSV' }).click()]);
const text = await (await import('node:fs/promises')).readFile(await dl.path(), 'utf8');
check(dl.suggestedFilename().startsWith('turbojet-') && text.startsWith('quantity,value,unit') && text.split('\n').filter(Boolean).every((l) => l.split(',').length === 3 || l.includes('"')), `CSV downloads (${dl.suggestedFilename()})`);

// exact entry: click a slider's value, type a textbook number (off the slider's step), Enter
const picVal = page.locator('aside .ctl', { hasText: 'Pressure ratio' }).locator('.val');
const picBox = page.locator('aside .ctl', { hasText: 'Pressure ratio' }).locator('.val-edit input');
await picVal.click(); await picBox.fill('12.3'); await picBox.press('Enter');
await page.waitForTimeout(300);
check((await picVal.textContent()) === '12.3' && new URLSearchParams((await hash()).split('?')[1]).get('pic') === '12.3', `typing 12.3 sets πc exactly (shows "${await picVal.textContent()}")`);
await picVal.click(); await picBox.fill('999'); await picBox.press('Escape');
check((await picVal.textContent()) === '12.3', 'Escape keeps the value');
await picVal.click(); await picBox.fill('999'); await picBox.press('Enter');
await page.waitForTimeout(300);
check((await picVal.textContent()) === '40.0', 'a value past the range is clamped to its end');

// pinned reference: pin a design, change it, the old one stays as a ghost with the changes; the link keeps it
await page.goto(`${BASE}/#/turbojet/perf/pic?M0=2&pic=10&Tt4=1670&h=11`);
await page.waitForTimeout(500);
const pinBtn = page.locator('footer .btn.pin');
await pinBtn.click();
// the link is written on the next frame: wait for it, not for a fixed time
await page.waitForFunction(() => location.hash.endsWith('&ref'), null, { timeout: 2000 }).catch(() => {});
check((await pinBtn.getAttribute('aria-pressed')) === 'true' && (await hash()).endsWith('&ref'), 'Pin pins the design (the link ends in "&ref")');
await picVal.click(); await picBox.fill('30'); await picBox.press('Enter');
await page.waitForTimeout(400);
check((await hash()).includes('&ref&ref.pic=10'), 'after a change the link holds only what differs from the pin');
check((await page.locator('.inset .curve.ghost').count()) >= 1 && (await page.locator('.inset .pt.ghost').count()) >= 1, 'the pinned design shows as a ghost on the chart');
const dvs = await page.locator('footer .dv').allTextContents();
check(dvs.length === 7 && dvs.every((d) => /^pinned: [\d.,]+ · [+\u2212±][\d.,]+\u00a0%$/.test(d)), `each readout shows the pinned value and its change (${dvs.slice(0, 2).join(', ')}…)`);
await page.reload();
await page.waitForTimeout(600);
check((await page.locator('.inset .curve.ghost').count()) >= 1 && (await pinBtn.getAttribute('aria-pressed')) === 'true', 'the link restores the pin');
await pinBtn.click();
await page.waitForTimeout(300);
check((await page.locator('.inset .curve.ghost').count()) === 0 && (await page.locator('footer .dv .in').count()) === 0 && !(await hash()).includes('ref'), 'Unpin removes the ghost, the changes and the pin from the link');

// theme
await page.locator('.switch').click();
await page.waitForTimeout(600);
check((await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark', 'theme switch goes dark');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/dark.png` });

// orbit and pan do not throw
const c = await page.locator('canvas').boundingBox();
await page.mouse.move(c.x + 400, c.y + 400); await page.mouse.down({ button: 'right' }); await page.mouse.move(c.x + 300, c.y + 350, { steps: 8 }); await page.mouse.up({ button: 'right' });
await page.mouse.move(c.x + 400, c.y + 400); await page.mouse.down(); await page.mouse.move(c.x + 450, c.y + 380, { steps: 8 }); await page.mouse.up();
await page.locator('.tool[aria-label="Recenter"]').click();
await page.waitForTimeout(800);

// Labels: off hides the parts' labels (the active part keeps its own), on brings them back
const shownLabels = () => page.evaluate(() => [...document.querySelectorAll('.label')].filter((l) => l.style.display !== 'none').length);
const labelsOn = await shownLabels(), labelsBtn = page.locator('.tool[aria-label="Labels"]');
await labelsBtn.click(); await page.waitForTimeout(300);
const hidden = await shownLabels();
await labelsBtn.click(); await page.waitForTimeout(300);
check(labelsOn > 1 && hidden <= 1 && (await shownLabels()) === labelsOn && (await labelsBtn.getAttribute('aria-pressed')) === 'true', `Labels hides the part labels (${labelsOn} → ${hidden}) and shows them again`);

// Compare: the tab, lenses, the table as legend, a click on a curve, a design shared with the engine tab, CSV
await page.locator('nav.engines a', { hasText: 'Compare' }).click();
await page.waitForSelector('.compare .chart svg path');
check((await hash()).startsWith('#/compare/map'), 'the Compare tab opens the Map lens');
check((await page.locator('.chart .curve').count()) >= 2, 'Map draws the engine curves');
await page.locator('.cbar .lenses button', { hasText: 'Mach' }).click();
check((await hash()).startsWith('#/compare/mach') && (await page.locator('.compare h2').textContent()) === 'Flight Mach', 'Mach lens: title and URL follow');
await page.locator('tr.row').first().locator('.eye').click();
await page.waitForTimeout(200);
check((await hash()).includes('hide=ramjet') && (await page.locator('tr.row.off').count()) === 1, 'the eye hides an engine and the link keeps it');
await page.locator('tr.row').first().locator('.eye').click();
await page.locator('.cbar .lenses button', { hasText: 'Map' }).click();
await page.locator('tr.row', { hasText: 'Turbojet' }).click();
const tj = page.locator('tr.detail input[type=range]').first();
await tj.focus(); for (let k = 0; k < 4; k++) await page.keyboard.press('ArrowRight');
await page.waitForTimeout(300);
const picCmp = new URLSearchParams((await hash()).split('?')[1]).get('turbojet.pic');
check(picCmp !== null, `a design slider in Compare writes the link (turbojet.pic=${picCmp})`);
const curve = await page.locator('.chart .curve').evaluateAll((ps) => ps.map((p) => p.getAttribute('d')));
const wrapBox = await page.locator('.chartwrap').boundingBox();
const tf = curve[0]; // the open engine draws last: take another one
const [, cx, cy] = /M([\d.]+) ([\d.]+)/.exec(tf);
await page.mouse.move(wrapBox.x + +cx, wrapBox.y + +cy);
await page.waitForTimeout(200);
check(await page.locator('.ctip').isVisible(), 'hovering a curve shows its numbers');
await page.mouse.click(wrapBox.x + +cx, wrapBox.y + +cy);
await page.waitForTimeout(300);
check((await page.locator('tr.row.open').count()) === 1, 'clicking a curve opens that engine in the table');
// bring the "?" into view first: the scroll it takes hides the tip, as it should
await page.locator('.q').scrollIntoViewIfNeeded();
await page.waitForTimeout(150);
await page.locator('.q').hover();
await page.waitForTimeout(250);
check((await page.locator('.tip.on b').textContent()) === 'Thrust and fuel', 'the "?" explains the chart');
const [cdl] = await Promise.all([page.waitForEvent('download'), page.locator('.compare .btn', { hasText: 'CSV' }).click()]);
const ctext = await (await import('node:fs')).promises.readFile(await cdl.path(), 'utf8');
check(cdl.suggestedFilename().startsWith('compare-') && ctext.trim().split('\n').length === 5, `Compare CSV downloads (${cdl.suggestedFilename()})`);
await page.locator('nav.engines a', { hasText: 'Turbojet' }).click();
await page.waitForSelector('.card h3');
check(new URLSearchParams((await hash()).split('?')[1]).get('pic') === picCmp, 'the turbojet tab has the πc set in Compare');
await page.goBack(); await page.waitForTimeout(400);
check((await hash()).startsWith('#/compare/map'), 'back returns to Compare');
await page.locator('nav.engines a', { hasText: 'Turbojet' }).click();
await page.waitForSelector('.card h3');

// language: Portuguese on request, English back; the choice is remembered
await page.locator('.lang-btn').nth(1).click();
await page.locator('.lang-menu button', { hasText: 'Português' }).click();
await page.waitForTimeout(500);
check((await page.locator('.lenses button').first().textContent()) === 'Entender' && (await page.evaluate(() => document.documentElement.lang)) === 'pt-BR', 'Português: tabs and <html lang> switch');
await page.reload(); await page.waitForTimeout(1200);
check((await page.locator('.lenses button').first().textContent()) === 'Entender', 'the language survives a reload');
await page.locator('.lang-btn').nth(1).click();
await page.locator('.lang-menu button', { hasText: 'English' }).click();
await page.waitForTimeout(400);
check((await page.locator('.lenses button').first().textContent()) === 'Learn', 'English again');

// units: imperial converts what is shown; the link and the inputs stay SI
await page.goto(`${BASE}/#/turbojet/perf/pic?M0=2&pic=10&Tt4=1670&h=11`);
await page.waitForTimeout(600);
const before = await hash();
await page.locator('.lang-btn').first().click();
await page.locator('.lang-menu button', { hasText: 'Imperial' }).click();
await page.waitForTimeout(400);
const foot = await page.locator('footer').innerText();
check(/lbf·s\/lbm/.test(foot) && /lbm\/\(lbf·h\)/.test(foot) && /ft\/s/.test(foot) && /lbf\b/.test(foot) && /lbm\/h/.test(foot) && !/N·s\/kg|m\/s|kN|kg\/h/.test(foot), 'imperial: every footer readout converts');
check((await hash()) === before, 'imperial: the link does not change');
const tt4 = page.locator('aside .ctl', { hasText: 'turbine entry' });
check((await tt4.locator('.val').textContent()) === '3,006\u00a0°R', `imperial: Tt4 1,670 K shows as 3,006 °R (${await tt4.locator('.val').textContent()})`);
check((await page.locator('.inset .u').first().textContent()).startsWith('lbf·s/lbm') && (await page.locator('.hud-meta').first().textContent()).includes('KFT'), 'imperial: the chart and the HUD show imperial units');
await tt4.locator('.val').click(); await tt4.locator('.val-edit input').fill('3000'); await tt4.locator('.val-edit input').press('Enter');
await page.waitForTimeout(400);
check(new URLSearchParams((await hash()).split('?')[1]).get('Tt4') === '1666.67', `a typed 3,000 °R is stored as 1666.67 K (${new URLSearchParams((await hash()).split('?')[1]).get('Tt4')})`);
await page.reload(); await page.waitForTimeout(1200);
check((await page.locator('.lang-btn').first().textContent()).includes('IMP'), 'the unit system survives a reload');
await page.locator('.lang-btn').first().click();
await page.locator('.lang-menu button', { hasText: 'SI' }).click();
await page.waitForTimeout(300);
check(/N·s\/kg/.test(await page.locator('footer').innerText()), 'SI again');

// the cycle: the switch heads Components in Design and sits on the Compare bar; it holds for every engine and the link carries it
const cyc = (name) => page.locator('.app:not(.mode-compare) aside .ghead .cycle button, .app.mode-compare .ccycle .cycle button', { hasText: name });
check((await page.locator('header .cycle').count()) === 0, 'the header has no cycle switch');
await page.evaluate(() => { location.hash = '#/turboprop/perf/tt'; });
await page.waitForTimeout(500);
await cyc('Real').click();
await page.waitForTimeout(500);
check((await hash()).includes('cycle=real') && (await page.locator('.hud-meta').first().textContent()).startsWith('REAL CYCLE'), 'Real: the link and the HUD say so');
check(new URLSearchParams((await hash()).split('?')[1]).get('tt') === '0.6' && !/—/.test(await page.locator('footer').innerText()), 'Real: the turboprop moves to its real default τt 0.6 and runs');
await page.locator('footer .btn', { hasText: 'Pin' }).click();
await cyc('Ideal').click();
await page.waitForTimeout(400);
check(!/[?&]cycle=real/.test(await hash()) && (await hash()).includes('ref.cycle=real') && new URLSearchParams((await hash()).split('?')[1]).get('tt') === '0.5', 'Ideal again: τt back to 0.5, the pin keeps its real cycle');
await page.locator('footer .btn', { hasText: 'Unpin' }).click();
await cyc('Real').click();
await page.locator('nav.engines a', { hasText: 'Compare' }).click();
await page.waitForTimeout(600);
check((await hash()).startsWith('#/compare/') && (await hash()).includes('cycle=real') && (await page.locator('.ccycle .cycle button[aria-pressed="true"]').textContent()) === 'Real', 'Compare engines keeps the cycle, on its own bar');
await cyc('Ideal').click();
await page.waitForTimeout(300);

// the real cycle beside the ideal one: the item's values and the T–s
await page.evaluate(() => { location.hash = '#/turbojet/cycle/compression?cycle=real&M0=2&pic=10'; });
await page.waitForTimeout(600);
check(/ideal 390 → 753/.test(await page.locator('.card .kv').innerText()) && (await page.locator('.inset path.curve.ghost').count()) === 1, 'Real: each value shows the ideal one under it, and the T–s draws the ideal cycle behind');
const idealBtn = page.locator('.inset .legend-toggle');
await idealBtn.click();
await page.waitForTimeout(200);
check((await idealBtn.getAttribute('aria-pressed')) === 'false' && (await page.locator('.inset path.curve.ghost').count()) === 0, 'Real: the ideal toggle hides the ideal cycle on the T–s');
await page.reload();
await page.waitForTimeout(800);
check((await page.locator('.inset .legend-toggle').getAttribute('aria-pressed')) === 'false' && (await page.locator('.inset path.curve.ghost').count()) === 0, 'the choice is remembered');
await page.locator('.inset .legend-toggle').click();
await page.waitForTimeout(200);
check((await page.locator('.inset path.curve.ghost').count()) === 1, 'and shows it again');
await page.evaluate(() => { location.hash = '#/turbojet/cycle/compression?M0=2&pic=10'; });
await page.waitForTimeout(400);
check(!/ideal/.test(await page.locator('.card .kv').innerText()) && (await page.locator('.inset path.curve.ghost').count()) === 0 && (await page.locator('.inset .legend-toggle').count()) === 0, 'Ideal: neither, and no toggle');

// the Components group: Real only, folded at first; a figure goes into the link and Restore takes it out
await page.evaluate(() => { location.hash = '#/turbojet/perf/pic'; });
await page.waitForTimeout(500);
check((await page.getByRole('button', { name: 'Components' }).count()) === 0 && (await cyc('Real').count()) === 1, 'Ideal: Components shows only its switch');
await cyc('Real').click();
await page.waitForTimeout(400);
const fold = page.getByRole('button', { name: 'Components' });
check((await fold.getAttribute('aria-expanded')) === 'true' && (await page.locator('#in-ec').isVisible()), 'Real: Components opens with the figures of each part');
check((await page.locator('aside a.tocompare').getAttribute('href')).startsWith('#/compare/'), 'Design: a link to compare with the other engines');
const F0 = await page.locator('footer').innerText();
await set('in-ec', 0.85);
await page.waitForTimeout(300);
check((await hash()).includes('ec=0.85') && (await page.locator('footer').innerText()) !== F0, 'a lower ec goes into the link and changes the results');
const comps = page.locator('aside .group', { has: page.getByRole('button', { name: 'Components' }) });
await comps.getByRole('button', { name: 'Restore defaults' }).click();
await page.waitForTimeout(300);
check(!/[?&]ec=/.test(await hash()) && (await comps.getByRole('button', { name: 'Restore defaults' }).count()) === 0, 'Restore defaults takes the figures back and hides itself');
await cyc('Ideal').click();
await page.waitForTimeout(300);

// the real-cycle note of an item shows in Real only
await page.evaluate(() => { location.hash = '#/turbojet/cycle/turbine?cycle=real'; });
await page.waitForTimeout(400);
const noteReal = await page.locator('.card p.realnote').count();
await page.evaluate(() => { location.hash = '#/turbojet/cycle/turbine'; });
await page.waitForTimeout(400);
check(noteReal === 1 && (await page.locator('.card p.realnote').count()) === 0, 'the real-cycle note shows in Real and not in Ideal');

// Fly: the design becomes a fixed engine; only the flight and the throttle move, and back to Design restores it
const go = async (h) => { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(400); };
const seg = (name) => page.locator('aside .lenses.tabs button', { hasText: name });
const sliders = () => page.locator('aside input[type=range]').evaluateAll((els) => els.map((e) => e.id).join());
await go('#/turbojet/perf/tt4?ab=0&cycle=real&M0=2&pic=10&Tt4=1670&h=11&mdot=50');
const footH = async () => (await page.locator('footer').boundingBox()).height;
await page.locator('.actions .pin').click();
await set('in-M0', 0.8);
await page.waitForTimeout(200);
const pinnedH = await footH();
await set('in-M0', 2);
await page.locator('.actions .pin').click();
await page.waitForTimeout(200);
const designed = { hash: await hash(), foot: await page.locator('footer').innerText(), sliders: await sliders() };
await seg('Fly').click();
await page.waitForTimeout(300);
check((await sliders()) === 'in-M0,in-Tt4,in-h' && /[?&]fly&/.test(await hash()), 'Fly: only M0, Tt4 and altitude stay as sliders, and the link says fly');
check((await page.locator('nav.items button.add').count()) === 0, 'Fly: a built engine takes no new component');
await set('in-M0', 0.8);
await page.waitForTimeout(300);
const built = (await page.locator('.built').innerText()).replace(/\s+/g, ' ');
check(/10\.0 → 12\.0/.test(built) && /50\.0 → 15\.\d kg\/s/.test(built), `Fly: πc and ṁ0 read design → now (got "${built}")`);
check(/Held at 1,16\d/.test(await page.locator('aside .gbody').innerText()), 'Fly: the panel says the compressor limit holds the throttle');
await page.locator('nav.items button', { hasText: 'Matching' }).click();
await page.waitForTimeout(200);
check((await page.locator('.hud-meta').first().innerText()).includes('DESIGNED AT M0 2.00') && (await page.locator('.inset path.curve.ghost').count()) === 1, 'Fly: the HUD names the design point, and Matching shows the T–s with the design behind');
check((await footH()) <= pinnedH + 1, 'Fly: the comparison with the design fits the readouts');
const flown = { link: await page.evaluate(() => location.href), foot: await page.locator('footer').innerText() };
const p3 = await ctx.newPage();
await p3.goto(flown.link);
await p3.waitForTimeout(800);
check((await p3.locator('footer').innerText()) === flown.foot, 'Fly: a copied link gives the same flight');
await p3.close();
await seg('Design').click();
await page.waitForTimeout(300);
check((await hash()) === designed.hash && (await page.locator('footer').innerText()) === designed.foot && (await sliders()) === designed.sliders, 'back to Design restores the design exactly, on the item it was on');
await page.goBack();
await page.waitForTimeout(400);
check((await page.locator('footer').innerText()) === flown.foot, 'browser Back returns to the flight');
await go('#/ramjet/anatomy/overview');
await seg('Fly').click({ force: true });
await page.waitForTimeout(200);
check((await seg('Fly').getAttribute('aria-disabled')) === 'true' && /no compressor or turbine/.test(await seg('Fly').getAttribute('title')) && !/[?&]fly/.test(await hash()), 'the ramjet keeps a Fly tab that says why it does not fly');
await seg('Learn').click();
check((await page.locator('aside .lenses.sub button').allTextContents()).join() === 'Anatomy,Cycle', 'Learn: the anatomy and the cycle, under the tabs');
check(/try it/i.test(await page.locator('aside .ghead').first().innerText()) && (await page.locator('aside .ghead .cycle').count()) === 0, 'Learn: the sliders stay, to try things, and the cycle is set in Design');
await go('#/turbojet/cycle/reheat?cycle=real&ab=1&M0=2&pic=10&Tt4=1670&Tt7=2200&h=11');
await seg('Fly').click();
await page.waitForTimeout(300);
const wetFoot = await page.locator('footer').innerText(), wetSliders = await sliders(), wetBuilt = await page.locator('.built').innerText();
await page.locator('.lever button', { hasText: 'Off' }).click();
await page.waitForTimeout(300);
check(wetSliders === 'in-M0,in-Tt4,in-Tt7,in-h' && (await sliders()) === 'in-M0,in-Tt4,in-h' && (await page.locator('footer').innerText()) !== wetFoot && (await page.locator('.built').innerText()) === wetBuilt, 'Fly: the afterburner goes out, the thrust changes and the core does not');
check((await page.locator('nav.items button.remove').count()) === 0, 'Fly: the afterburner cannot be taken off a built engine');
await page.locator('.lever button', { hasText: 'Lit' }).click();
await page.waitForTimeout(300);
check((await page.locator('footer').innerText()) === wetFoot, 'Fly: lit again, the same thrust');
await go('#/turbojet/anatomy/overview?ab=0');

// the flight charts: the lens opens on them in flight, their point follows the flight, and the hover reads a curve
await go('#/turbojet/cycle/turbine?cycle=real&ab=0&M0=2&pic=10&Tt4=1670&h=11&fly');
await page.waitForTimeout(300);
check((await title()) === 'Speed and altitude' && (await page.locator('.inset svg[role=img]').count()) === 2, 'Fly: a link in flight opens the Fly tab, on thrust and S against speed, per altitude');
const dotAt = () => page.locator('.inset .pt.cur').first().getAttribute('cx');
const x0 = await dotAt();
await set('in-M0', 1);
await page.waitForTimeout(200);
check(+(await dotAt()) < +x0, 'Fly: the point moves along the curve with M0');
const plot = await page.locator('.inset .hit').first().boundingBox();
await page.mouse.move(plot.x + plot.width / 2, plot.y + plot.height / 2);
await page.waitForTimeout(150);
check(/kN/.test(await page.locator('body').innerText()) && (await page.locator('.inset .pk[display="none"]').count()) === 1, 'Fly: the hover reads the nearest curve');
await page.mouse.move(700, 20);
await page.locator('nav.items button', { hasText: 'Operating line' }).click();
await page.waitForTimeout(200);
check((await page.locator('.inset .limit').count()) === 1 && (await page.locator('.inset path.curve').count()) === 2, 'Fly: the operating line, with the compressor limit');

// comparing with a pin or flying never moves the page: the stage, the panel and the footer keep their boxes
const boxes = () => page.evaluate(() => ['.stage', 'aside', 'footer', 'footer .actions'].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => v.toFixed(1)).join(); }).join(' '));
for (const [w, h] of [[1440, 900], [1280, 720], [1000, 800]]) {
  await page.setViewportSize({ width: w, height: h });
  await go('#/turbojet/perf/tt4?cycle=real&ab=0&M0=2&pic=10&Tt4=1670&h=11&mdot=50');
  await page.waitForTimeout(300);
  const b0 = await boxes();
  await page.locator('.btn.pin').click();
  await set('in-M0', 1.5);
  const b1 = await boxes();
  await page.locator('.btn.pin').click();
  await set('in-M0', 2);
  await seg('Fly').click();
  await page.waitForTimeout(100);
  const b2 = await boxes();
  check(b0 === b1 && b0 === b2, `${w} px: Pin and Fly leave the stage, the panel and the footer in place${b0 === b1 && b0 === b2 ? '' : ` (${b0} | ${b1} | ${b2})`}`);
}
await page.setViewportSize({ width: 1440, height: 900 });

// what does change size moves there: the panel below the card starts from where it was, and ends with no offset
await go('#/turbojet/perf/tt4?cycle=real&ab=0&M0=2&pic=10&Tt4=1670&h=11&mdot=50');
await page.waitForTimeout(600);
const glide = (lens) => page.evaluate(async (n) => {
  const sw = document.querySelector('aside .group'), y = () => sw.getBoundingClientRect().top;
  const from = y();
  document.querySelectorAll('aside [role=tab]')[n].click();
  const seen = [];
  for (const t0 = performance.now(); performance.now() - t0 < 600;) { await new Promise(requestAnimationFrame); seen.push(y()); }
  return { from, end: seen.at(-1), between: seen.some((v) => Math.abs(v - from) > 1 && Math.abs(v - seen.at(-1)) > 1), moving: sw.getAnimations().length };
}, lens);
const slid = await glide(0);
check(Math.abs(slid.end - slid.from) > 5 && slid.between && slid.moving === 0, `the panel slides to its new place (${slid.from} to ${slid.end})`);
await page.emulateMedia({ reducedMotion: 'reduce' });
const still = await glide(1);
check(!still.between, 'with reduced motion it goes there at once');
await page.emulateMedia({ reducedMotion: null });

// what loads on its own takes the saved language: the Theory text, the chart labels
{
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } }), p = await c.newPage();
  const wants = [];
  p.on('request', (r) => wants.push(r.url()));
  await p.addInitScript(() => localStorage.setItem('ps.lang', 'pt'));
  await p.goto(`${BASE}/#/turbojet/anatomy/burner`);
  await p.waitForSelector('canvas');
  await p.waitForTimeout(500);
  check(wants.some((u) => /Charts-/.test(u)) && !wants.some((u) => /TheoryPage-/.test(u)), 'the charts are fetched ahead, Theory is not');
  await p.goto(`${BASE}/#/theory/offdesign`);
  await p.waitForSelector('.theory h2');
  const pt = await p.locator('.theory').innerText();
  check(/Voando um motor fixo/.test(pt) && !/Flying a fixed engine/i.test(pt), 'Theory opened after the engine is in Portuguese');
  await p.getByRole('button', { name: 'Idioma: PT' }).click();
  await p.getByText('English', { exact: true }).click();
  await p.waitForTimeout(400);
  const eng = await p.locator('.theory').innerText();
  check(!/Voando um motor fixo/.test(eng) && /Theory/.test(eng), 'and turns to English with the rest');
  await c.close();
}

// a direct link to a chart, the chart file arriving late: the box waits for it, then grows to the next chart
{
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } }), p = await c.newPage();
  await p.route(/Charts-/, async (r) => { await new Promise((f) => setTimeout(f, 800)); await r.continue(); });
  await p.goto(`${BASE}/#/turbojet/cycle/turbine`, { waitUntil: 'commit' });
  await p.waitForSelector('footer');
  const empty = await p.locator('.inset').count();
  await p.waitForSelector('.inset svg[role=img]');
  await p.waitForTimeout(400);
  // the animation itself, not its frames: software rendering draws too few of them to sample
  const grows = await p.evaluate(async () => {
    const box = document.querySelector('.inset'), h0 = box.offsetHeight;
    document.querySelectorAll('aside [role=tab]')[1].click();
    for (let n = 0; n < 20; n++) {
      await new Promise((f) => setTimeout(f, 5));
      const k = box.getAnimations().map((a) => a.effect.getKeyframes()).find((f) => f[0].height);
      if (k) return k[0].height === `${h0}px` && k[1].height !== k[0].height;
    }
    return false;
  });
  check(empty === 0 && grows, 'the chart box waits for its chart, then grows to the next one');
  await c.close();
}

// the turbofan flies too: πf and α join the design → now rows; mixed, the afterburner lights in flight
await go('#/turbofan/anatomy/overview?cycle=real&M0=0.8&pic=24&pif=1.8&alpha=5&Tt4=1670&h=11&mix=0');
await seg('Fly').click();
await page.waitForTimeout(150);
await set('in-Tt4', 1300);
await page.waitForTimeout(200);
const fanRows = await page.locator('.built').innerText();
check(/1\.80 → 1\.4\d/.test(fanRows) && /5\.0 → 6\.\d/.test(fanRows), 'turbofan in flight: πf and α settle by themselves');
check((await title()) === 'Speed and altitude' && (await page.locator('.inset svg[role=img]').count()) === 2, 'turbofan in flight: its own flight charts');
await seg('Design').click();
await go('#/turbofan/perf/flightmix?cycle=real&M0=0.8&pic=24&pif=3&Tt4=1670&h=11&mix=1&ab=1&Tt7=2200&fly&fly.M0=1.5');
await page.waitForTimeout(400);
const mixRows = await page.locator('.built').innerText();
check((await title()) === 'Speed and altitude' && (await page.locator('.inset svg[role=img]').count()) === 2 && /3\.00 → 2\.\d/.test(mixRows) && /2\.\d → [23]\.\d/.test(mixRows), `mixed turbofan in flight: charts, πf and α (got "${mixRows.replace(/\s+/g, " ")}")`);
await go('#/turbofan/perf/throttlemix');
await page.waitForTimeout(400);
const hookMark = await page.evaluate(() => { const s = document.querySelector('.inset svg[role=img]'), c = s.querySelector('circle.cur, .cur circle, .cur'); return c && [c.getBoundingClientRect().top, s.getBoundingClientRect().top]; });
check((await page.locator('.inset path.curve').count()) === 2 && hookMark && hookMark[0] >= hookMark[1], 'mixed turbofan in flight: the afterburner adds its branch, and the point stays inside the chart');
await seg('Design').click();
await go('#/turbofan/anatomy/overview?mix=0&ab=0');

// the turboprop: τt and ηprop in the rows, and no word on a nozzle that never chokes
await go('#/turboprop/perf/flight?cycle=real&M0=0.6&pic=15&Tt4=1500&tt=0.6&etaProp=0.83&h=6&fly&fly.M0=0.85&fly.Tt4=1200');
await page.waitForTimeout(400);
const propRows = (await page.locator('.built').innerText()).replace(/\s+/g, ' ');
check((await title()) === 'Speed and altitude' && /0\.60 → 0\.6\d/.test(propRows) && /0\.83 → 0\.79/.test(propRows) && !/choked/.test(await page.locator('aside .gbody').first().innerText()), `turboprop in flight: τt and ηprop (got "${propRows}")`);
check((await page.locator('.inset circle.cur').count()) === 2, 'turboprop in flight: the point shows on both charts');
await seg('Design').click();

// a file missing while a new version goes live: the page fetches it again and reloads, once
for (const [what, file] of [['the 3D chunk', /EngineScene-.*\.js/], ['the entry script', /assets\/index-.*\.js/]]) {
  for (const times of [1, Infinity]) {
    const c = await browser.newContext(), p = await c.newPage();
    let n = 0, loads = 0;
    p.on('load', () => loads++);
    await p.route(file, (r) => (n++ < times ? r.fulfill({ status: 404, body: 'not found', headers: { 'cache-control': 'public, max-age=31536000, immutable' } }) : r.continue()));
    await p.goto(`${BASE}/#/turbojet/anatomy/burner`);
    if (times === 1) {
      const back = await p.waitForSelector('canvas', { timeout: 15000 }).then(() => true, () => false);
      check(back, `${what} missing once: the page recovers by itself`);
    } else {
      await p.waitForTimeout(3000);
      check(loads <= 2, `${what} missing for good: one reload, no loop (${loads} loads)`);
    }
    await c.close();
  }
}

check(errors.length === 0, `no console errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
await browser.close();
process.exit(failed ? 1 : 0);
