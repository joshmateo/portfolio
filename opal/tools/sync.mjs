#!/usr/bin/env node
/**
 * Syncs a site's vendored opal/ directory from a pinned tag in joshmateo/opal,
 * or verifies that the vendored copy has zero local drift.
 *
 *   node opal/tools/sync.mjs <tag>        # pull tag (e.g. v0.1.0) into opal/ and stamp .upstream.json
 *   node opal/tools/sync.mjs --check      # verify vendored opal/ matches .upstream.json sha256
 */
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OPAL_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_REPO = 'https://github.com/joshmateo/opal.git';
const VENDOR_PATHS = [
  'LICENSE',
  'OPAL.md',
  'contract.json',
  'manifest.json',
  'structural.css',
  'primitives',
  'tools',
];

function listVendorFiles(root) {
  const out = [];
  const walk = (rel) => {
    const full = path.join(root, rel);
    if (!fs.existsSync(full)) return;
    const st = fs.statSync(full);
    if (st.isDirectory()) {
      for (const name of fs.readdirSync(full).sort()) {
        if (name.startsWith('.') || name === 'fixture.html') continue;
        walk(path.join(rel, name));
      }
    } else {
      out.push(rel.split(path.sep).join('/'));
    }
  };
  for (const entry of VENDOR_PATHS) walk(entry);
  return out.sort();
}

export function hashVendorTree(root = OPAL_DIR) {
  const hash = crypto.createHash('sha256');
  const files = listVendorFiles(root);
  for (const rel of files) {
    hash.update(`${rel}\0`);
    hash.update(fs.readFileSync(path.join(root, rel)));
    hash.update('\0');
  }
  return { sha256: hash.digest('hex'), files };
}

function copyVendorTree(srcRoot, destRoot) {
  const files = listVendorFiles(srcRoot);
  for (const entry of VENDOR_PATHS) {
    const dest = path.join(destRoot, entry);
    fs.rmSync(dest, { recursive: true, force: true });
  }
  for (const rel of files) {
    const src = path.join(srcRoot, rel);
    const dest = path.join(destRoot, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
    if (rel.startsWith('tools/') && rel.endsWith('.mjs')) {
      fs.chmodSync(dest, 0o755);
    }
  }
  return hashVendorTree(destRoot);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const args = process.argv.slice(2);
  const upstreamFile = path.join(OPAL_DIR, '.upstream.json');

  if (args.includes('--check')) {
    if (!fs.existsSync(upstreamFile)) {
      console.error('opal sync: missing opal/.upstream.json (run: node opal/tools/sync.mjs <tag>)');
      process.exit(1);
    }
    const meta = JSON.parse(fs.readFileSync(upstreamFile, 'utf8'));
    const { sha256 } = hashVendorTree(OPAL_DIR);
    if (sha256 !== meta.sha256) {
      console.error(`opal sync: local drift detected in opal/ (expected ${meta.tag}@${meta.commit.slice(0, 7)}). Edit upstream in ${meta.repo}, tag a release, and re-sync.`);
      process.exit(1);
    }
    console.log(`opal sync: clean (${meta.tag} @ ${meta.commit.slice(0, 7)})`);
    process.exit(0);
  }

  const tag = args.find((a) => !a.startsWith('--'));
  const repoArg = args.find((a) => a.startsWith('--repo='));
  const repo = repoArg ? repoArg.slice(7) : DEFAULT_REPO;
  const targetDirArg = args.find((a) => a.startsWith('--dest='));
  const destDir = targetDirArg ? path.resolve(targetDirArg.slice(7)) : OPAL_DIR;

  if (!tag) {
    console.error('usage: sync.mjs <tag> [--repo=<git-url>] [--dest=<dir>] | sync.mjs --check');
    process.exit(2);
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'opal-sync-'));
  try {
    execFileSync('git', ['clone', '--depth', '1', '--branch', tag, '--quiet', repo, tmp], { stdio: 'inherit' });
    const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: tmp, encoding: 'utf8' }).trim();
    fs.mkdirSync(destDir, { recursive: true });
    const { sha256, files } = copyVendorTree(tmp, destDir);
    const meta = {
      repo: 'joshmateo/opal',
      tag,
      commit,
      sha256,
      files: files.length,
    };
    fs.writeFileSync(path.join(destDir, '.upstream.json'), `${JSON.stringify(meta, null, 2)}\n`);
    console.log(`opal sync: vendored ${meta.repo}@${tag} (${commit.slice(0, 7)}, ${files.length} files) -> ${destDir}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
