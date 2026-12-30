#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { spawn } from 'node:child_process';
import { ROOT, SRC } from './compiler/utils.mjs';

const PORT = String(process.env.DEV_PORT || 8000);
const COMPILER_DIR = path.join(ROOT, 'compiler');
const BUILD_SCRIPT = path.join(ROOT, 'build.mjs');

let building = false;
let pendingTrigger = '';
let activeBuildChild = null;
let shuttingDown = false;

function runDevBuild(trigger = 'initial') {
  if (shuttingDown) return;
  if (building) {
    pendingTrigger = trigger;
    return;
  }
  building = true;
  const start = performance.now();
  // Run build.mjs in a fresh Node process so edits to build.mjs or compiler/*.mjs are never shadowed by ESM cache
  const child = spawn(process.execPath, [BUILD_SCRIPT], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  activeBuildChild = child;

  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
  child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

  child.on('close', (code) => {
    if (activeBuildChild === child) activeBuildChild = null;
    const ms = (performance.now() - start).toFixed(1);
    if (!shuttingDown) {
      if (code === 0) {
        const firstLine = stdout.trim().split('\n')[0] || 'Build complete';
        console.log(`[dev] ${firstLine} (${ms}ms · ${trigger})`);
      } else {
        console.error(`[dev] Build failed in ${ms}ms (${trigger}):\n${stderr.trim() || stdout.trim()}`);
      }
    }
    building = false;
    if (pendingTrigger && !shuttingDown) {
      const next = pendingTrigger;
      pendingTrigger = '';
      runDevBuild(next);
    }
  });
}

runDevBuild('initial');

const devAuthor = process.env.DEV_AUTHOR ?? '1';
const server = spawn(process.execPath, [path.join(ROOT, 'tests', 'visual', 'serve-dist.mjs')], {
  stdio: 'inherit',
  env: { ...process.env, PW_PORT: PORT, DEV_AUTHOR: devAuthor },
});

let timer = null;
let lastChanged = '';
function scheduleBuild(label) {
  lastChanged = label;
  clearTimeout(timer);
  timer = setTimeout(() => {
    runDevBuild(lastChanged);
  }, 50);
}

const watchers = [];
watchers.push(
  fs.watch(SRC, { recursive: true }, (_event, filename) => {
    if (!filename || filename.endsWith('.DS_Store')) return;
    scheduleBuild(`src/${filename}`);
  })
);
const OPAL_DIR = path.join(ROOT, 'opal');
if (fs.existsSync(COMPILER_DIR)) {
  watchers.push(
    fs.watch(COMPILER_DIR, { recursive: true }, (_event, filename) => {
      if (!filename || filename.endsWith('.DS_Store')) return;
      scheduleBuild(`compiler/${filename}`);
    })
  );
}
if (fs.existsSync(OPAL_DIR)) {
  watchers.push(
    fs.watch(OPAL_DIR, { recursive: true }, (_event, filename) => {
      if (!filename || filename.endsWith('.DS_Store')) return;
      scheduleBuild(`opal/${filename}`);
    })
  );
}
if (fs.existsSync(BUILD_SCRIPT)) {
  watchers.push(
    fs.watch(BUILD_SCRIPT, () => {
      scheduleBuild('build.mjs');
    })
  );
}

console.log(`[dev] Watching src/, compiler/, opal/, and build.mjs — preview at http://127.0.0.1:${PORT}/`);

function shutdown() {
  shuttingDown = true;
  clearTimeout(timer);
  pendingTrigger = '';
  for (const w of watchers) w.close();
  if (activeBuildChild) {
    activeBuildChild.kill('SIGTERM');
    activeBuildChild = null;
  }
  server.kill('SIGTERM');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
