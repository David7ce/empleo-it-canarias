/**
 * Adaptador del BOE (Boletín Oficial del Estado).
 *
 * Fuente: API de datos abiertos del BOE, sin clave.
 *   https://www.boe.es/datosabiertos/api/boe/sumario/AAAAMMDD
 * Se lee solo la sección II.B (oposiciones y concursos) y, cuando hace falta el
 * texto, el XML oficial de la disposición:
 *   https://www.boe.es/diario_boe/xml.php?id=BOE-A-...
 */
import { HttpError, get, getJson } from './http.mjs';
import { classifyOffer, isJobOfferNotice } from './classify.mjs';
import { extractAccess, extractDeadline, extractGrupo, extractPlazas, extractTitulacion } from './parse.mjs';
import { excerpt, htmlToText, normalize } from './text.mjs';

const API = 'https://www.boe.es/datosabiertos/api/boe/sumario';
const XML = 'https://www.boe.es/diario_boe/xml.php';

export const BOE_SOURCE = {
  id: 'boe',
  label: 'BOE',
  longLabel: 'Boletín Oficial del Estado',
  url: 'https://www.boe.es/diario_boe/',
  api: 'https://www.boe.es/datosabiertos/api/boe/sumario/{AAAAMMDD}',
  scope: 'Estado, comunidades autónomas y administración local de toda España',
  what: 'Convocatorias y concursos de la sección II.B. Es la publicación en la que la ley obliga a anunciar las plazas de las administraciones públicas.',
  method: 'API oficial de datos abiertos (JSON) + XML de cada disposición',
  caveat: 'Solo la sección II.B. Las bases completas suelen estar en el boletín provincial o en la sede del organismo.',
};

const CANARY_PROVINCES = ['santa cruz de tenerife', 'las palmas'];
const arr = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function prettyOrg(raw) {
  const text = String(raw || '').trim();
  if (!text) return 'BOE';
  if (text !== text.toUpperCase()) return text;
  const lower = text.toLowerCase();
  const small = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en', 'para', 'con', 'por', 'a', 'al']);
  return lower
    .split(/\s+/)
    .map((word, index) => (index > 0 && small.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ');
}

export function scopeFromBoe(departamento, title) {
  const dep = normalize(departamento);
  if (dep.includes('comunidad autonoma de canarias')) {
    return { scope: 'canarias', place: 'Canarias' };
  }
  if (dep.includes('administracion local')) {
    const m = String(title).match(/\(([^()]+)\)\s*\.?\s*$/);
    const place = m ? m[1].trim() : null;
    if (place && CANARY_PROVINCES.some((p) => normalize(place).includes(p))) {
      return { scope: 'local-canarias', place };
    }
    return { scope: 'otra', place: place ?? 'Administración local' };
  }
  return { scope: 'estado', place: prettyOrg(departamento) };
}

function isoFromCompact(value) {
  const raw = String(value || '');
  if (!/^\d{8}$/.test(raw)) return null;
  return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
}

function displayDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} de ${MONTHS[m - 1]} de ${y}`;
}

/** Extrae metadatos + texto de una disposición desde su XML oficial. */
export function parseBoeXml(xml) {
  const meta = (tag) => {
    const m = String(xml).match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
    return m ? htmlToText(m[1]) : null;
  };
  const textoBlock = String(xml).match(/<texto[^>]*>([\s\S]*?)<\/texto>/i);
  const text = textoBlock ? htmlToText(textoBlock[1]) : htmlToText(xml);
  return {
    departamento: meta('departamento'),
    titulo: meta('titulo'),
    fechaPublicacion: isoFromCompact(meta('fecha_publicacion')),
    diarioNumero: meta('diario_numero'),
    texto: text,
  };
}

/**
 * @param {object} opts
 * @param {string[]} opts.dates fechas ISO a recorrer (subconjunto de días)
 * @param {ReturnType<import('./http.mjs').createCache>} opts.cache
 * @param {number} [opts.maxTextFetches]
 * @param {(msg: string) => void} [opts.log]
 */
export async function collectBoe({ dates, cache, maxTextFetches = 60, log = () => {} }) {
  const corpus = [];
  const offers = [];
  const stats = { days: 0, daysWithoutBulletin: 0, items: 0, itCandidates: 0, textFetched: 0, errors: [] };
  const seen = new Set();
  let budget = maxTextFetches;

  for (const date of dates) {
    const compact = date.replace(/-/g, '');
    let sumario;
    try {
      sumario = await cache.get(`${API}/${compact}`, () => getJson(`${API}/${compact}`));
    } catch (error) {
      if (error instanceof HttpError && (error.status === 404 || error.status === 410)) {
        stats.daysWithoutBulletin += 1;
        continue;
      }
      stats.errors.push(`${date}: ${error.message}`);
      continue;
    }

    stats.days += 1;
    const diario = arr(sumario?.data?.sumario?.diario)[0];
    if (!diario) continue;
    const seccion = arr(diario.seccion).find((s) => String(s.codigo).toUpperCase() === '2B');
    if (!seccion) continue;

    for (const dep of arr(seccion.departamento)) {
      for (const epi of arr(dep.epigrafe)) {
        for (const item of arr(epi.item)) {
          const officialId = item.identificador;
          if (!officialId || seen.has(officialId)) continue;
          seen.add(officialId);
          stats.items += 1;

          const title = htmlToText(item.titulo || '');
          const { scope, place } = scopeFromBoe(dep.nombre, title);
          const url =
            typeof item.url_html === 'string' && item.url_html.startsWith('http')
              ? item.url_html
              : `https://www.boe.es/diario_boe/txt.php?id=${officialId}`;
          const pdfUrl = typeof item.url_pdf === 'object' ? item.url_pdf?.texto ?? null : null;

          const base = {
            source: 'boe',
            officialId,
            title,
            organism: prettyOrg(dep.nombre),
            scope,
            place,
            publishedAt: date,
            bulletin: `BOE núm. ${diario.numero ?? '—'} — ${displayDate(date)}`,
            section: 'II.B Oposiciones y concursos',
            url,
            pdfUrl,
          };
          corpus.push({ ...base, section: seccion.nombre ?? base.section });

          const guess = classifyOffer(title);
          const maybeIT = guess.isIT || scope === 'canarias' || scope === 'local-canarias';
          // El título del BOE para la administración local es genérico
          // ("referente a la convocatoria para proveer una plaza"): sin el
          // texto no se puede saber de qué plaza se trata.
          const needsText = guess.level !== 'confirmado' && maybeIT && budget > 0;

          if (!needsText) {
            if (guess.isIT && isJobOfferNotice(title)) offers.push(buildOffer(base, title, '', guess, null));
            continue;
          }

          budget -= 1;
          stats.textFetched += 1;
          let parsed = null;
          try {
            const xml = await cache.get(`${XML}?id=${officialId}`, () => get(`${XML}?id=${officialId}`, { accept: 'application/xml' }).then((r) => r.body));
            parsed = parseBoeXml(xml);
            // El XML trae el nombre del departamento con mayúsculas y minúsculas
            // correctas, mejor que el sumario.
            if (parsed.departamento) base.organism = parsed.departamento;
          } catch (error) {
            stats.errors.push(`${officialId}: ${error.message}`);
          }

          const body = parsed?.texto ?? '';
          const finalGuess = classifyOffer(title, body);
          if (finalGuess.isIT && isJobOfferNotice(title)) {
            stats.itCandidates += 1;
            offers.push(buildOffer(base, title, body, finalGuess, parsed));
          }
        }
      }
    }
  }

  log(`BOE: ${stats.days} boletines, ${stats.items} disposiciones, ${offers.length} TIC`);
  return { corpus, offers, stats };
}

function buildOffer(base, title, body, guess, parsed) {
  const plazas = extractPlazas(title, body);
  const access = extractAccess(title, body);
  const deadline = extractDeadline(body, base.publishedAt);
  const grupo = extractGrupo(title, body);
  const titulacion = extractTitulacion(body || title);
  const requirementsText = findRequirements(body);

  return {
    ...base,
    plazas,
    access,
    grupo,
    titulacion,
    deadline: deadline.date,
    deadlineBasis: deadline.basis,
    deadlineQuote: deadline.quote,
    deadlineDays: deadline.days,
    it: {
      level: guess.level,
      families: guess.families,
      reasons: guess.reasons.slice(0, 6),
      score: guess.score,
      plazaNames: guess.plazaNames ?? [],
    },
    excerpt: excerpt(requirementsText || body || title, 420),
    hasFullText: Boolean(body),
  };
}

/** Busca el bloque de requisitos para mostrar lo relevante, no el BOE entero. */
function findRequirements(text) {
  if (!text) return '';
  const flat = text.replace(/\s+/g, ' ');
  const m = flat.match(/(?:requisitos?(?: de los aspirantes| de los participantes)?|titulaci[oó]n(?: requerida| exigida)?)[:\s]([\s\S]{0,900})/i);
  if (m) return m[1];
  const idx = flat.toLowerCase().indexOf('titulaci');
  if (idx > -1) return flat.slice(idx, idx + 700);
  return '';
}
