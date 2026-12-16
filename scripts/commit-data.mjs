#!/usr/bin/env node
/**
 * Commit (and optionally push) the generated data after `npm run refresh`, so
 * the daily task leaves the repo clean instead of three modified files.
 *
 *   node scripts/commit-data.mjs           commit only
 *   node scripts/commit-data.mjs --push    commit, then push if it is safe
 *
 * The data is versioned on purpose: ingest merges each run with the previous
 * one (`firstSeenAt`, offers that left their source), so git and its private
 * remote are its history and its backup.
 *
 * Safety:
 * - Commits only DATA_FILES, with `git commit --only`: anything else the owner
 *   has staged or modified stays as it was.
 * - Does nothing on a branch other than main, or during a merge, rebase,
 *   cherry-pick or revert.
 * - Pushes only when every commit ahead of the upstream is one of its own data
 *   commits (subject starts with DATA_PREFIX): the owner's unpushed work is
 *   never published by a scheduled task.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DATA_FILES = ['data/offers.json', 'data/sources.json', 'data/state.json', 'public/data/corpus.json'];
export const DATA_PREFIX = 'data: refresh ';
const BUSY = ['MERGE_HEAD', 'REBASE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply'];

/** The commit subject: date and number of IT offers, read from offers.json. */
export function dataSubject(date, offersJson) {
  const day = date.toISOString().slice(0, 10);
  let count = null;
  try {
    const parsed = JSON.parse(offersJson);
    const offers = Array.isArray(parsed) ? parsed : parsed?.offers;
    if (Array.isArray(offers)) count = offers.length;
  } catch { /* keep null */ }
  return `${DATA_PREFIX}${day}${count == null ? '' : ` (${count} ofertas TIC)`}`;
}

/**
 * What to do, from facts about the repo. Pure, so the rules are tested
 * without a repository.
 */
export function plan({ branch, busy, changed, aheadSubjects, hasUpstream, push }) {
  if (branch !== 'main') return { commit: false, push: false, reason: `rama ${branch || '(detached)'}, no main` };
  if (busy) return { commit: false, push: false, reason: `operación de git en curso (${busy})` };
  const commit = changed.length > 0;
  if (!push) return { commit, push: false, reason: commit ? null : 'sin cambios en los datos' };
  if (!hasUpstream) return { commit, push: false, reason: 'main no tiene upstream' };
  const foreign = aheadSubjects.filter((subject) => !subject.startsWith(DATA_PREFIX));
  if (foreign.length) {
    return { commit, push: false, reason: `hay ${foreign.length} commit(s) sin publicar que no son de datos: el push queda para el dueño` };
  }
  const pending = aheadSubjects.length + (commit ? 1 : 0);
  return { commit, push: pending > 0, reason: pending ? null : 'nada que publicar' };
}

function git(root, args) {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true });
  return { ok: r.status === 0, out: (r.stdout ?? '').trim(), err: (r.stderr ?? '').trim() };
}

function facts(root, push) {
  const gitDir = git(root, ['rev-parse', '--git-dir']).out;
  const abs = join(root, gitDir);
  const busy = BUSY.find((name) => existsSync(join(abs, name))) ?? null;
  const branch = git(root, ['branch', '--show-current']).out;
  const changed = git(root, ['status', '--porcelain', '--', ...DATA_FILES]).out.split('\n').filter(Boolean);
  const upstream = git(root, ['rev-parse', '--abbrev-ref', '@{u}']);
  const aheadSubjects = upstream.ok
    ? git(root, ['log', '--format=%s', '@{u}..HEAD']).out.split('\n').filter(Boolean)
    : [];
  return { branch, busy, changed, aheadSubjects, hasUpstream: upstream.ok, push };
}

export function main(argv = process.argv.slice(2), root = join(dirname(fileURLToPath(import.meta.url)), '..')) {
  const push = argv.includes('--push');
  const decision = plan(facts(root, push));
  if (decision.commit) {
    const subject = dataSubject(new Date(), readFileSync(join(root, 'data', 'offers.json'), 'utf8'));
    const done = git(root, ['commit', '--only', '-m', subject, '--', ...DATA_FILES]);
    if (!done.ok) {
      console.error(`[datos] commit fallido: ${done.err || done.out}`);
      return 1;
    }
    console.log(`[datos] ${subject}`);
  } else if (decision.reason) {
    console.log(`[datos] sin commit: ${decision.reason}`);
  }
  if (decision.push) {
    const pushed = git(root, ['push', '--quiet']);
    if (!pushed.ok) {
      console.error(`[datos] push fallido: ${pushed.err || pushed.out}`);
      return 1;
    }
    console.log('[datos] publicado en el remoto');
  } else if (push && decision.reason && decision.commit) {
    console.log(`[datos] sin push: ${decision.reason}`);
  }
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main();
