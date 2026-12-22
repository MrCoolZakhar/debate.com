#!/usr/bin/env node
// Runs a command (npm run build: `next build`) only when no other build of this
// repo is running on this machine; otherwise it waits its turn (1 Dec 2026).
//
// Peter's MacBook has 8 GB of memory and several Claude sessions work in this
// repo at once. One `next build` takes about 2.5 GB and two CPU cores; two at
// once (or one beside a dev server) ran the Mac out of memory, so it lagged or
// crashed. The lock is a directory in the system temp folder, created
// atomically; it holds the owner's pid, so a lock left by a build that died is
// noticed and taken over. On Vercel or CI the command just runs.
//
//   node scripts/one-build-at-a-time.mjs next build

import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [cmd, ...args] = process.argv.slice(2);
if (!cmd) {
  console.error('usage: one-build-at-a-time.mjs <command> [args...]');
  process.exit(2);
}

const lockDir = join(tmpdir(), 'gavelling-next-build.lock');
const pidFile = join(lockDir, 'pid');
const WAIT_MS = 3000;
const MAX_WAIT_MS = 30 * 60 * 1000;

function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

function holderPid() {
  try { return Number(readFileSync(pidFile, 'utf8').trim()); } catch { return NaN; }
}

function tryLock() {
  try {
    mkdirSync(lockDir);
    writeFileSync(pidFile, String(process.pid));
    return true;
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    const pid = holderPid();
    // A lock with no live owner is left over from a build that died: take it.
    // (A brand new lock may not have its pid written yet: wait one round.)
    if (!Number.isNaN(pid) && !alive(pid)) {
      rmSync(lockDir, { recursive: true, force: true });
      return tryLock();
    }
    return false;
  }
}

function release() {
  if (holderPid() === process.pid) rmSync(lockDir, { recursive: true, force: true });
}

// Node's default heap on an 8 GB Mac is about 2 GB, and the build's TypeScript
// check outgrew it (1 Dec 2026: "JavaScript heap out of memory" after
// "Running TypeScript"). Locally, unless NODE_OPTIONS already sets a limit,
// give it 4.5 GB (3 GB ran out on 22 Dec 2026); only the type-check worker inherits it (Next strips the flag
// from its page workers), and the lock keeps it to one build at a time.
const LOCAL_HEAP_MB = 4608;

function childEnv(local) {
  const env = { ...process.env };
  if (local && !/max[-_]old[-_]space[-_]size/.test(env.NODE_OPTIONS || '')) {
    env.NODE_OPTIONS = `${env.NODE_OPTIONS ? `${env.NODE_OPTIONS} ` : ''}--max-old-space-size=${LOCAL_HEAP_MB}`;
  }
  return env;
}

function run(local) {
  const child = spawn(cmd, args, { stdio: 'inherit', shell: false, env: childEnv(local) });
  const forward = (sig) => { try { child.kill(sig); } catch {} };
  process.on('SIGINT', forward);
  process.on('SIGTERM', forward);
  child.on('error', (e) => { console.error(e.message); release(); process.exit(1); });
  child.on('exit', (code, signal) => {
    release();
    if (signal) process.kill(process.pid, signal);
    process.exit(code ?? 1);
  });
}

if (process.env.VERCEL || process.env.CI) {
  run(false);
} else {
  const started = Date.now();
  let told = false;
  const attempt = () => {
    if (tryLock()) {
      if (told) console.log('The other build finished. Starting this one.');
      process.on('exit', release);
      run(true);
      return;
    }
    if (!told) {
      console.log(`Another build of this repo is running (pid ${holderPid() || 'starting'}). Waiting for it to finish, so the Mac does not run out of memory...`);
      told = true;
    }
    if (Date.now() - started > MAX_WAIT_MS) {
      console.error('Waited 30 minutes for the other build. Giving up; run the build again later.');
      process.exit(1);
    }
    setTimeout(attempt, WAIT_MS);
  };
  attempt();
}
