#!/usr/bin/env node
/**
 * Añade una oferta a mano (empleo privado sin listado legible, un anuncio que te
 * pasan por correo, una plaza que solo está en un PDF…). Se guarda en
 * `data/manual/offers.json`; la ingesta la clasifica y, si es TIC, aparece en la
 * lista como una fuente más.
 *
 *   node scripts/add-offer.mjs --title "Técnico/a de sistemas" --url https://…
 *   node scripts/add-offer.mjs --title "Dev backend" --url https://… --company "ACME" \
 *        --place "Santa Cruz de Tenerife" --mode remoto --text "Pegan la descripción aquí"
 *
 * Sin dependencias ni red: solo escribe el archivo.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyOffer } from './lib/classify.mjs';
import { normalizeManualOffer } from './lib/manual.mjs';
import { collapse } from './lib/text.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILE = join(ROOT, 'data', 'manual', 'offers.json');

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const take = (name) => {
      if (arg === `--${name}`) {
        args[name] = String(argv[++i] ?? '');
        return true;
      }
      return false;
    };
    ['title', 'url', 'company', 'place', 'mode', 'kind', 'text'].some(take);
  }
  return args;
}

async function readAll() {
  try {
    const payload = JSON.parse(await readFile(FILE, 'utf8'));
    return Array.isArray(payload) ? payload : (payload?.offers ?? []);
  } catch {
    return [];
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.title || !args.url) {
    console.error('Uso: node scripts/add-offer.mjs --title "…" --url "https://…" [--company "…"] [--place "…"] [--mode presencial|remoto|hibrido] [--kind privada|publica] [--text "…"]');
    process.exitCode = 1;
    return;
  }
  if (!/^https?:\/\//i.test(args.url)) {
    console.error(`La URL no parece una URL: ${args.url}`);
    process.exitCode = 1;
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const entry = normalizeManualOffer({ ...args, addedAt: today }, today);
  if (!entry) {
    console.error('La oferta necesita al menos un título y una URL http(s).');
    process.exitCode = 1;
    return;
  }

  const all = await readAll();
  const duplicate = all.find((raw) => String(raw.url ?? '').trim() === entry.url);
  if (duplicate) {
    console.log(`Ya estaba añadida (${collapse(String(duplicate.title ?? ''))}); no se duplica.`);
    return;
  }

  all.push({
    title: entry.title,
    url: entry.url,
    ...(entry.company ? { company: entry.company } : {}),
    ...(entry.place ? { place: entry.place } : {}),
    ...(entry.mode ? { mode: entry.mode } : {}),
    ...(entry.kind ? { kind: entry.kind } : {}),
    ...(entry.text ? { text: entry.text } : {}),
    addedAt: entry.addedAt,
  });

  await mkdir(dirname(FILE), { recursive: true });
  await writeFile(FILE, `${JSON.stringify(all, null, 2)}\n`, 'utf8');

  const guess = classifyOffer(entry.title, entry.text);
  console.log(`Añadida: ${entry.title}`);
  console.log(`  modalidad: ${entry.mode ?? 'sin indicar'} · lugar: ${entry.place ?? 'sin indicar'} · ${entry.kind}`);
  if (guess.isIT) {
    console.log(`  sector TIC: ${guess.level} (${guess.families.join(', ') || 'sin familia'})`);
    console.log('  Ejecuta `npm run ingest` y `npm run build` para verla en la app.');
  } else {
    console.log('  No se clasifica como TIC: se guarda, pero no aparecerá en la lista.');
    console.log('  Si el anuncio es TIC, pega su descripción en --text o cambia el título.');
  }
}

main().catch((error) => {
  console.error('[add-offer] fallo:', error);
  process.exitCode = 1;
});
