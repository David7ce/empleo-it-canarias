#!/usr/bin/env node
/**
 * Comprobación en vivo de las cuatro fuentes. No forma parte de `npm test`
 * (que corre sin red): se ejecuta a mano o desde la tarea programada para
 * detectar el día en que una administración cambia su HTML o su API.
 *
 *   npm run test:live
 *   npm run test:live -- --date 2026-11-18
 *
 * Sale con código 1 si alguna fuente deja de responder con la forma esperada.
 */
import { get } from './lib/http.mjs';
import { parseBopSummary } from './lib/bop.mjs';
import { parseArchive, parseBulletin } from './lib/boc.mjs';
import { parseCabildoPage } from './lib/cabildo.mjs';
import { parseEmpleaDetail, parseEmpleaList } from './lib/emplea.mjs';
import { REMOTIVE_CATEGORIES } from './lib/remotive.mjs';
import { parseWwr } from './lib/wwr.mjs';
import { addDays } from './lib/text.mjs';

const args = process.argv.slice(2);
const dateArg = args.includes('--date') ? args[args.indexOf('--date') + 1] : null;
const today = dateArg ? new Date(`${dateArg}T00:00:00Z`) : new Date();

const results = [];

async function check(name, fn) {
  const started = Date.now();
  try {
    const detail = await fn();
    results.push({ name, ok: true, ms: Date.now() - started, detail });
    console.log(`✓ ${name} (${Date.now() - started} ms) — ${detail}`);
  } catch (error) {
    results.push({ name, ok: false, ms: Date.now() - started, detail: error.message });
    console.log(`✗ ${name} — ${error.message}`);
  }
}

function iso(offsetDays) {
  return addDays(today.toISOString().slice(0, 10), offsetDays);
}

// BOE: el último día con boletín en los últimos 7.
await check('BOE sumario', async () => {
  let lastError = 'ningún boletín en 7 días';
  for (let offset = 0; offset >= -7; offset -= 1) {
    const date = iso(offset);
    const url = `https://www.boe.es/datosabiertos/api/boe/sumario/${date.replace(/-/g, '')}`;
    try {
      const { body } = await get(url, { accept: 'application/json' });
      const json = JSON.parse(body);
      const diarios = json?.data?.sumario?.diario;
      const list = Array.isArray(diarios) ? diarios : diarios ? [diarios] : [];
      if (!list.length) throw new Error('sumario sin diario');
      const sections = (list[0].seccion || []).map((s) => s.codigo);
      if (!sections.includes('2B')) throw new Error('sin sección 2B');
      return `${date}: ${sections.length} secciones`;
    } catch (error) {
      lastError = `${date}: ${error.message}`;
    }
  }
  throw new Error(lastError);
});

// BOC: archivo del año + un boletín real con disposiciones.
await check('BOC archivo y sumario', async () => {
  const year = today.getUTCFullYear();
  const { body: archive } = await get(`https://www.gobiernodecanarias.org/boc/archivo/${year}`);
  const bulletins = parseArchive(archive, year);
  if (!bulletins.length) throw new Error('archivo sin boletines');
  const last = bulletins[bulletins.length - 1];
  const url = `https://www.gobiernodecanarias.org/boc/${last.year}/${last.number}`;
  const { body } = await get(url);
  const items = parseBulletin(body, last);
  if (items.length < 5) throw new Error(`boletín ${last.number} con ${items.length} disposiciones`);
  return `${bulletins.length} boletines, último ${last.number} con ${items.length} disposiciones`;
});

// Cabildo: listado de convocatorias abiertas.
await check('Cabildo convocatorias', async () => {
  const { body } = await get('https://tenerife.es/convocatorias-de-empleo-publico');
  const items = parseCabildoPage(body);
  if (items.length < 5) throw new Error(`solo ${items.length} trámites en el listado`);
  return `${items.length} convocatorias abiertas`;
});

// BOP: primer día con boletín en los últimos 15.
await check('BOP sumario', async () => {
  let lastError = 'ningún boletín en 15 días';
  for (let offset = 0; offset >= -15; offset -= 1) {
    const date = iso(offset);
    try {
      const { body } = await get(
        `https://bopsantacruzdetenerife.es/bopsc2/sumario.php?codigopub=1&fecha_mas_reciente=${date}`,
      );
      if (!/SUMARIO DEL BOLET/i.test(body)) throw new Error('sin sumario');
      const bulletin = parseBopSummary(body);
      if (bulletin.items.length < 5) throw new Error(`${bulletin.items.length} anuncios`);
      return `${date}: boletín ${bulletin.number} con ${bulletin.items.length} anuncios`;
    } catch (error) {
      lastError = `${date}: ${error.message}`;
    }
  }
  throw new Error(lastError);
});

// Cabildo Emplea: listado privado paginado + una ficha con sus campos.
await check('Cabildo Emplea listado y ficha', async () => {
  const { body } = await get('https://cabildoemplea.es/categoria/ofertas-de-empleo');
  const items = parseEmpleaList(body);
  if (items.length < 5) throw new Error(`solo ${items.length} anuncios en el listado`);
  const { body: detail } = await get(items[0].url);
  const parsed = parseEmpleaDetail(detail);
  if (!parsed.title || !parsed.relative) throw new Error('ficha sin título o sin fecha');
  return `${items.length} anuncios, primero «${parsed.title}» (${parsed.relative})`;
});

// Remotive: API JSON con ofertas TIC.
await check('Remotive API', async () => {
  const { body } = await get('https://remotive.com/api/remote-jobs', { accept: 'application/json' });
  const jobs = JSON.parse(body)?.jobs ?? [];
  if (!jobs.length) throw new Error('sin ofertas');
  const tic = jobs.filter((job) => REMOTIVE_CATEGORIES[job.category]);
  return `${jobs.length} ofertas, ${tic.length} TIC`;
});

// We Work Remotely: RSS de programación con región por item.
await check('WWR RSS', async () => {
  const { body } = await get('https://weworkremotely.com/categories/remote-programming-jobs.rss', {
    accept: 'application/rss+xml, application/xml',
  });
  const items = parseWwr(body);
  if (items.length < 5) throw new Error(`solo ${items.length} items`);
  return `${items.length} ofertas remotas`;
});

const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} fuentes correctas`);
if (failed.length) {
  console.log('\nSi una fuente falla, revisa su adaptador en scripts/lib/ y el HTML actual.');
  process.exitCode = 1;
}
