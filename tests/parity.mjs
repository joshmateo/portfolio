#!/usr/bin/env node
/**
 * Visual parity: pixel-diff the working tree against a base ref (default `main`).
 *
 *   npm run parity                       # all routes x 4 viewports x Ink/Paper vs main
 *   npm run parity -- --route=/about.html --vp=mobile --theme=ink
 *   npm run parity -- --base=origin/main
 *
 * Use for refactors that must not change a single pixel (opal extraction, CSS moves).
 * Not part of `npm test`: it builds twice and takes a few minutes.
 *
 * (Avoid ports Chromium/fetch block as unsafe, e.g. 4190.)
 *
 * Noise floor: a pair that differs is re-shot from both builds. If either build differs
 * from itself, it is reported as UNSTABLE (timing), not as a regression.
 * Exit code 1 only when a stable pair differs.
 */
import { chromium } from '@playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preparePage } from './visual/helpers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};

const BASE_REF = arg('base', 'main');
const ONLY_ROUTE = arg('route', '');
const ONLY_VP = arg('vp', '');
const ONLY_THEME = arg('theme', '');
const PORT_BASE = Number(arg('port', 4210));

const ROUTES = [
  '/', '/about.html', '/labs/', '/labs/sculpt/', '/labs/glitch/', '/labs/optics/',
  '/work/spotify-encore.html', '/work/square-online-store.html', '/work/amplify-market.html',
  '/writing/blending-brand-and-product.html', '/404.html',
];
const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  ipadLand: { width: 1024, height: 660 },
  ipadPort: { width: 820, height: 1180 },
  mobile: { width: 375, height: 812 },
};
const THEMES = ['ink', 'paper'];

const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: 'pipe', encoding: 'utf8' });

function serve(cwd, port) {
  const child = spawn('node', ['tests/visual/serve-dist.mjs'], {
    cwd,
    env: { ...process.env, PW_PORT: String(port) },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  return child;
}

async function waitFor(port) {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`);
      if (res.ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`server on ${port} did not start`);
}

const wt = fs.mkdtempSync(path.join(os.tmpdir(), 'parity-base-'));
const servers = [];
let browser;
async function cleanup() {
  servers.forEach((s) => s.kill());
  await browser?.close().catch(() => {});
  try { run('git', ['worktree', 'remove', '--force', wt], ROOT); } catch { fs.rmSync(wt, { recursive: true, force: true }); }
}
process.on('SIGINT', () => cleanup().finally(() => process.exit(130)));

try {
  console.log(`parity: base=${BASE_REF}`);
  fs.rmSync(wt, { recursive: true, force: true });
  run('git', ['worktree', 'add', '--detach', wt, BASE_REF], ROOT);
  console.log('parity: building base and working tree...');
  run('node', ['build.mjs'], wt);
  run('node', ['build.mjs'], ROOT);

  const PORT_A = PORT_BASE;
  const PORT_B = PORT_BASE + 1;
  servers.push(serve(wt, PORT_A), serve(ROOT, PORT_B));
  await Promise.all([waitFor(PORT_A), waitFor(PORT_B)]);

  browser = await chromium.launch();
  const diffPage = await (await browser.newContext()).newPage();

  const shot = async (port, route, vp, theme) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce', colorScheme: 'dark' });
    const page = await ctx.newPage();
    await preparePage(page, { theme, viewport: VIEWPORTS[vp] });
    await page.goto(`http://127.0.0.1:${port}${route}`);
    // Lazy images otherwise land mid-screenshot at random; force them in and decode them first.
    await page.evaluate(async () => {
      document.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; });
      await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
    });
    await page.waitForTimeout(700);
    // Third-party embeds (Spotify, video) repaint on their own clock and are not ours to diff.
    const buf = await page.screenshot({ fullPage: true, style: 'iframe { visibility: hidden !important; }' });
    await ctx.close();
    return buf;
  };

  const diff = (a, b) => diffPage.evaluate(async ([x, y]) => {
    const load = (s) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = `data:image/png;base64,${s}`; });
    const [ia, ib] = await Promise.all([load(x), load(y)]);
    if (ia.width !== ib.width || ia.height !== ib.height) return { size: `${ia.width}x${ia.height} vs ${ib.width}x${ib.height}` };
    const px = (i) => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; };
    const da = px(ia);
    const db = px(ib);
    let n = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let p = 0; p < da.length; p += 4) {
      if (Math.abs(da[p] - db[p]) > 6 || Math.abs(da[p + 1] - db[p + 1]) > 6 || Math.abs(da[p + 2] - db[p + 2]) > 6) {
        n++;
        const X = (p / 4) % ia.width;
        const Y = Math.floor(p / 4 / ia.width);
        x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
      }
    }
    return n ? { px: n, bbox: [x0, y0, x1, y1] } : { px: 0 };
  }, [a.toString('base64'), b.toString('base64')]);

  let total = 0, real = 0, unstable = 0;
  for (const route of ROUTES) {
    if (ONLY_ROUTE && route !== ONLY_ROUTE) continue;
    for (const vp of Object.keys(VIEWPORTS)) {
      if (ONLY_VP && vp !== ONLY_VP) continue;
      for (const theme of THEMES) {
        if (ONLY_THEME && theme !== ONLY_THEME) continue;
        total++;
        const base = await shot(PORT_A, route, vp, theme);
        const head = await shot(PORT_B, route, vp, theme);
        const d = await diff(base, head);
        if (d.px === 0) continue;
        // Real regression only if both builds reproduce themselves; otherwise it is timing noise.
        const [base2, head2] = [await shot(PORT_A, route, vp, theme), await shot(PORT_B, route, vp, theme)];
        const [baseSelf, headSelf] = [await diff(base, base2), await diff(head, head2)];
        if (baseSelf.px !== 0 || headSelf.px !== 0) { unstable++; console.log(`UNSTABLE ${route} ${vp} ${theme} ${JSON.stringify(d)} (a build differs from itself)`); }
        else { real++; console.log(`DIFF     ${route} ${vp} ${theme} ${JSON.stringify(d)}`); }
      }
    }
  }
  console.log(`parity: ${total} comparisons, ${real} differ, ${unstable} unstable (noise)`);
  await cleanup();
  process.exit(real ? 1 : 0);
} catch (err) {
  console.error(err.stderr || err.message || err);
  await cleanup();
  process.exit(2);
}
