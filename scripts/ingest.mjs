#!/usr/bin/env node
/**
 * Ingesta de convocatorias: BOE, BOC (Gobierno de Canarias) y Cabildo de Tenerife.
 *
 *   node scripts/ingest.mjs                      # últimos 21 días
 *   node scripts/ingest.mjs --days 45 --refresh  # más ventana, sin caché
 *   node scripts/ingest.mjs --sources boe,boc    # solo esas fuentes
 *
 * Escribe:
 *   data/offers.json    convocatorias TIC que pinta la app
 *   data/corpus.json    todas las convocatorias de empleo indexadas (verificador)
 *   data/sources.json   registro de fuentes + resultado de esta ejecución
 *
 * No inventa datos: lo que no se puede leer con certeza queda a null y la app
 * lo muestra como "sin dato". La única fecha calculada es el plazo estimado.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCache, HttpError } from './lib/http.mjs';
import { isoRange } from './lib/text.mjs';
import { CLASSIFIER_VERSION } from './lib/classify.mjs';
import { collectBoe } from './lib/boe.mjs';
import { collectBoc } from './lib/boc.mjs';
import { collectCabildo } from './lib/cabildo.mjs';
import { MANUAL_SOURCES, SOURCES } from './lib/sources.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');

function parseArgs(argv) {
  const args = { days: 21, sources: 'boe,boc,cabildo', refresh: false, cache: true, maxText: 80, today: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--days') args.days = Number(argv[++i]);
    else if (arg === '--sources') args.sources = String(argv[++i]);
    else if (arg === '--refresh') args.refresh = true;
    else if (arg === '--no-cache') args.cache = false;
    else if (arg === '--max-text') args.maxText = Number(argv[++i]);
    else if (arg === '--today') args.today = String(argv[++i]);
  }
  return args;
}

async function readJson(path, fallback) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return fallback;
  }
}

async function writeJson(path, value) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

/** Conserva convocatorias antiguas solo mientras sigan siendo útiles. */
function keepPrevious(offer, todayIso) {
  if (!offer || !offer.id) return false;
  // Un cambio en el clasificador invalida lo ingestado antes: se vuelve a
  // descargar y a clasificar en vez de arrastrar resultados obsoletos.
  if (offer.classifierVersion !== CLASSIFIER_VERSION) return false;
  if (offer.source === 'cabildo') return false; // el portal es la lista viva
  if (offer.deadline) {
    const diff = (Date.parse(`${todayIso}T00:00:00Z`) - Date.parse(`${offer.deadline}T00:00:00Z`)) / 86400000;
    return diff <= 7;
  }
  if (!offer.publishedAt) return false;
  const age = (Date.parse(`${todayIso}T00:00:00Z`) - Date.parse(`${offer.publishedAt}T00:00:00Z`)) / 86400000;
  return age <= 120;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const today = args.today ? new Date(`${args.today}T00:00:00Z`) : new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const dates = isoRange(args.days, today);
  const enabled = new Set(args.sources.split(',').map((s) => s.trim()).filter(Boolean));
  const startedAt = new Date().toISOString();

  const cache = createCache(join(DATA, 'cache'), { enabled: args.cache, refresh: args.refresh });
  const log = (msg) => console.log(`[ingest] ${msg}`);

  /** @type {Record<string, any>} */
  const report = { generatedAt: startedAt, window: { days: args.days, from: dates[0], to: todayIso }, sources: {}, errors: [] };
  const offers = [];
  const corpus = [];

  if (enabled.has('boe')) {
    const t0 = Date.now();
    try {
      const res = await collectBoe({ dates, cache, maxTextFetches: args.maxText, log });
      offers.push(...res.offers);
      corpus.push(...res.corpus);
      report.sources.boe = { ok: true, ms: Date.now() - t0, ...res.stats, offers: res.offers.length };
    } catch (error) {
      report.sources.boe = { ok: false, error: error.message, ms: Date.now() - t0 };
      report.errors.push(`BOE: ${error.message}`);
    }
  }

  if (enabled.has('boc')) {
    const t0 = Date.now();
    try {
      const res = await collectBoc({ dates, cache, maxTextFetches: Math.max(args.maxText, 400), log });
      offers.push(...res.offers);
      corpus.push(...res.corpus);
      report.sources.boc = { ok: true, ms: Date.now() - t0, ...res.stats, offers: res.offers.length };
    } catch (error) {
      report.sources.boc = { ok: false, error: error.message, ms: Date.now() - t0 };
      report.errors.push(`BOC: ${error.message}`);
    }
  }

  if (enabled.has('cabildo')) {
    const t0 = Date.now();
    try {
      const statePath = join(DATA, 'state.json');
      const state = await readJson(statePath, { cabildoSeen: {} });
      const seen = new Map(Object.entries(state.cabildoSeen ?? {}));
      const res = await collectCabildo({ cache, seen, log });
      offers.push(...res.offers);
      corpus.push(...res.corpus);
      await writeJson(statePath, { ...state, cabildoSeen: Object.fromEntries(res.seen) });
      report.sources.cabildo = { ok: true, ms: Date.now() - t0, ...res.stats, offers: res.offers.length };
    } catch (error) {
      report.sources.cabildo = { ok: false, error: error.message, ms: Date.now() - t0 };
      report.errors.push(`Cabildo: ${error.message}`);
    }
  }

  // Normaliza identificadores y fusiona con lo que ya se había ingestado.
  const previous = await readJson(join(DATA, 'offers.json'), { offers: [] });
  const merged = new Map();
  for (const offer of previous.offers ?? []) {
    if (keepPrevious(offer, todayIso)) merged.set(offer.id, offer);
  }
  for (const offer of offers) {
    const id = `${offer.source}:${offer.officialId}`;
    merged.set(id, finalize({ ...offer, id }, todayIso));
  }

  const finalOffers = [...merged.values()].sort((a, b) => {
    const byDate = String(b.publishedAt ?? b.firstSeenAt ?? '').localeCompare(String(a.publishedAt ?? a.firstSeenAt ?? ''));
    if (byDate !== 0) return byDate;
    return a.title.localeCompare(b.title, 'es');
  });

  // El verificador compara contra títulos oficiales: corpus único por id y
  // acotado a la ventana (se dice en la UI).
  const corpusMap = new Map();
  for (const item of corpus) {
    const id = `${item.source}:${item.officialId}`;
    if (!corpusMap.has(id)) {
      corpusMap.set(id, {
        id,
        source: item.source,
        officialId: item.officialId,
        title: item.title,
        organism: item.organism,
        scope: item.scope,
        place: item.place ?? null,
        publishedAt: item.publishedAt ?? null,
        firstSeenAt: item.firstSeenAt ?? null,
        section: item.section ?? null,
        url: item.url,
      });
    }
  }

  const bySource = {};
  for (const offer of finalOffers) bySource[offer.source] = (bySource[offer.source] ?? 0) + 1;
  for (const item of corpusMap.values()) {
    report.sources[item.source] = report.sources[item.source] ?? { ok: true };
  }

  const payload = {
    generatedAt: startedAt,
    window: report.window,
    counts: {
      offers: finalOffers.length,
      corpus: corpusMap.size,
      bySource,
      open: finalOffers.filter((o) => o.deadlineBasis !== 'desconocido' || o.openByPortal).length,
    },
    offers: finalOffers,
  };

  await writeJson(join(DATA, 'offers.json'), payload);
  await writeJson(join(ROOT, 'public', 'data', 'corpus.json'), {
    generatedAt: startedAt,
    window: report.window,
    count: corpusMap.size,
    items: [...corpusMap.values()],
  });
  await writeJson(join(DATA, 'sources.json'), {
    generatedAt: startedAt,
    sources: SOURCES,
    manualSources: MANUAL_SOURCES,
    report,
    cache: cache.stats,
  });

  log(`Total: ${finalOffers.length} convocatorias TIC · ${corpusMap.size} en el corpus de verificación`);
  if (report.errors.length) {
    console.warn('[ingest] avisos:');
    for (const error of report.errors) console.warn(`  - ${error}`);
  }
}

function finalize(offer, todayIso) {
  const deadlineStatus = !offer.deadline
    ? offer.openByPortal
      ? 'abierta-portal'
      : 'sin-plazo'
    : offer.deadline < todayIso
      ? 'cerrada'
      : 'abierta';
  return { ...offer, deadlineStatus, classifierVersion: CLASSIFIER_VERSION };
}

main().catch((error) => {
  if (error instanceof HttpError) {
    console.error(`[ingest] fuente no disponible: ${error.message}`);
  } else {
    console.error('[ingest] fallo:', error);
  }
  process.exitCode = 1;
});
