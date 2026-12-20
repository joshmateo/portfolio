#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { spawn } from 'node:child_process';
import { ROOT, SRC } from './compiler/utils.mjs';
import { build } from './build.mjs';

const PORT = String(process.env.DEV_PORT || 8000);

function runDevBuild(trigger = 'initial') {
  const start = performance.now();
  try {
    const { cssHash, pageCount } = build({ dev: true, quiet: true });
    const ms = (performance.now() - start).toFixed(1);
    console.log(`[dev] Rebuilt ${pageCount} pages (css v=${cssHash}) in ${ms}ms (${trigger})`);
  } catch (err) {
    const ms = (performance.now() - start).toFixed(1);
    console.error(`[dev] Build failed in ${ms}ms (${trigger}):\n${err.message}`);
  }
}

runDevBuild('initial');

const server = spawn(process.execPath, [path.join(ROOT, 'tests', 'visual', 'serve-dist.mjs')], {
  stdio: 'inherit',
  env: { ...process.env, PW_PORT: PORT },
});

let timer = null;
let lastChanged = '';
const watcher = fs.watch(SRC, { recursive: true }, (_event, filename) => {
  if (!filename || filename.endsWith('.DS_Store')) return;
  lastChanged = `src/${filename}`;
  clearTimeout(timer);
  timer = setTimeout(() => {
    runDevBuild(lastChanged);
  }, 40);
});

console.log(`[dev] Watching src/ for changes — preview at http://127.0.0.1:${PORT}/`);

function shutdown() {
  watcher.close();
  server.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
