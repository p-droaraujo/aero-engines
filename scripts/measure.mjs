/**
 * Speed and loading checks (definition of done, items 14–15), run against the production build:
 *   BASE=http://127.0.0.1:4173 CHROME=… node scripts/measure.mjs
 * 1. Opening Theory first never downloads the 3D chunk.
 * 2. An engine screen without formulas never downloads KaTeX.
 * 3. Slider drag: time spent in the input handler (React + physics) and in each animation frame
 *    (scene update + WebGL submit), over 120 moves. Headless Chrome uses software GL, so these
 *    numbers are pessimistic.
 */
import { chromium } from 'playwright-core';
import { gzipSync } from 'node:zlib';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4173';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = false;
const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); if (!ok) failed = true; };

async function requestsFor(hash, wait = 1500) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const urls = [];
  page.on('request', (r) => urls.push(r.url()));
  await page.goto(`${BASE}/${hash}`);
  await page.waitForTimeout(wait);
  await page.close();
  return urls;
}

const theory = await requestsFor('#/theory/brayton');
check(!theory.some((u) => /EngineScene/.test(u)), 'Theory first: no 3D chunk downloaded');
check(theory.some((u) => /katex/.test(u)), 'Theory first: KaTeX downloaded (it has formulas)');
const anatomy = await requestsFor('#/turbojet/anatomy/overview', 2500);
check(anatomy.some((u) => /EngineScene/.test(u)), 'Engine screen: 3D chunk downloaded');
check(!anatomy.some((u) => /katex/.test(u)), 'Engine screen without formulas: no KaTeX downloaded');

// initial JS: every script the page downloads before any lazy chunk (Theory first, so no 3D), gzip-compressed
{
  const page = await browser.newPage();
  const bodies = [];
  page.on('response', async (r) => { if (r.url().endsWith('.js')) bodies.push({ url: r.url(), body: await r.body().catch(() => Buffer.alloc(0)) }); });
  await page.goto(`${BASE}/#/theory/thrust`);
  await page.waitForTimeout(1500);
  const lazy = /katex|TheoryPage|EngineScene|\/pt-/;
  const initial = bodies.filter((b) => !lazy.test(b.url)).reduce((n, b) => n + gzipSync(b.body).length, 0) / 1000;
  console.log(`initial JS: ${initial.toFixed(1)} kB gzip (${bodies.filter((b) => !lazy.test(b.url)).length} files)`);
  check(initial <= 100, 'initial JS ≤ 100 kB gzip');
  await page.close();
}

// slider drag
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window);
  window.__frames = [];
  // sum every callback that runs in the same animation frame (same timestamp)
  window.requestAnimationFrame = (cb) => raf((t) => { const t0 = performance.now(); cb(t); const d = performance.now() - t0; const last = window.__frames.at(-1); if (last && last.t === t) last.ms += d; else window.__frames.push({ t, ms: d }); });
});
await page.goto(`${BASE}/#/turbojet/perf/pic`);
await page.waitForSelector('canvas');
await page.waitForTimeout(2500);
const handler = await page.evaluate(async () => {
  const input = document.getElementById('in-Tt4');
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  const times = [];
  window.__frames.length = 0;
  for (let i = 0; i < 120; i++) {
    const v = 1300 + (i % 60) * 10;
    const t0 = performance.now();
    set.call(input, String(v));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    times.push(performance.now() - t0);
    await new Promise((r) => requestAnimationFrame(() => r()));
  }
  return times;
});
const frames = await page.evaluate(() => window.__frames.map((f) => f.ms));
const stat = (a) => { const s = [...a].sort((x, y) => x - y); return { median: s[Math.floor(s.length / 2)], p95: s[Math.floor(s.length * 0.95)], max: s.at(-1) }; };
const h = stat(handler), f = stat(frames);
console.log(`input handler ms: median ${h.median.toFixed(2)}, p95 ${h.p95.toFixed(2)}, max ${h.max.toFixed(2)}`);
console.log(`frame work ms:    median ${f.median.toFixed(2)}, p95 ${f.p95.toFixed(2)}, max ${f.max.toFixed(2)}`);
check(h.p95 + f.p95 < 16, 'slider move + frame under 16 ms (p95)');
await browser.close();
process.exit(failed ? 1 : 0);
