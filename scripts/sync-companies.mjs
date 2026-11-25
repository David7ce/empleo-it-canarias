#!/usr/bin/env node
/**
 * sync-companies.mjs — data/companies.json from the tech-companies-canarias list.
 *
 *   node scripts/sync-companies.mjs [ruta-al-clon]
 *
 * Default: D:\Workspaces\Git-clones\tech-companies-canarias (the third-party clone;
 * never edited or committed here). The output is versioned so the app builds and
 * deploys without the clone; re-run this only to pick up upstream changes.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { parseCompaniesTs } from './lib/companies.mjs';

const DEFAULT_CLONE = join('D:', 'Workspaces', 'Git-clones', 'tech-companies-canarias');
const REPO_URL = 'https://github.com/DanielRamosAcosta/tech-companies-canarias';

const root = resolve(import.meta.dirname, '..');
const clone = resolve(process.argv[2] ?? DEFAULT_CLONE);
const sourceFile = join(clone, 'src', 'companies.ts');

let raw;
try {
  raw = readFileSync(sourceFile, 'utf8');
} catch {
  console.error(`No encuentro ${sourceFile}. Pasa la ruta del clon como argumento.`);
  process.exit(1);
}

const companies = parseCompaniesTs(raw);
if (companies.length < 10) {
  console.error(`Solo ${companies.length} empresas: el formato de origen ha cambiado.`);
  process.exit(1);
}

let commit = null;
try {
  commit = execFileSync('git', ['-C', clone, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
} catch {
  // Sin git enfrente: el JSON sigue siendo válido, solo pierde el commit de origen.
}

const payload = {
  generatedAt: new Date().toISOString(),
  source: { repo: REPO_URL, commit, license: 'CC0-1.0', file: 'src/companies.ts' },
  count: companies.length,
  companies,
};

writeFileSync(join(root, 'data', 'companies.json'), `${JSON.stringify(payload, null, 2)}\n`);
console.log(`data/companies.json: ${companies.length} empresas${commit ? ` (origen ${commit})` : ''}`);
