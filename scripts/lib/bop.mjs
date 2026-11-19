/**
 * Adaptador del BOP de Santa Cruz de Tenerife (Boletín Oficial de la Provincia).
 *
 * Fuente: `sumario.php?codigopub=1&fecha_mas_reciente=AAAA-MM-DD`, una página
 * PHP con el sumario completo del boletín de esa fecha. Si no hubo boletín ese
 * día, la página no trae sumario.
 *
 * Límite conocido: el sumario publica cada anuncio como texto, sin enlace
 * propio ni texto completo; el detalle está en el PDF del boletín. Por eso:
 *   - se indexa el título oficial y se enlaza al sumario y al PDF,
 *   - no se extrae plazo (no hay texto donde leerlo),
 *   - la clasificación TIC usa el título, que en el BOP sí nombra la plaza.
 */
import { createHash } from 'node:crypto';
import { get } from './http.mjs';
import { classifyOffer, isJobOfferNotice, isResultNotice } from './classify.mjs';
import { extractAccess, extractPlazas } from './parse.mjs';
import { collapse, htmlToText, normalize } from './text.mjs';

const BASE = 'https://bopsantacruzdetenerife.es';
const SUMMARY = `${BASE}/bopsc2/sumario.php?codigopub=1&fecha_mas_reciente=`;

export const BOP_SOURCE = {
  id: 'bop',
  label: 'BOP Tenerife',
  longLabel: 'Boletín Oficial de la Provincia de Santa Cruz de Tenerife',
  url: `${BASE}/bopsc2/main1.php`,
  api: `${SUMMARY}{AAAA-MM-DD}`,
  scope: 'Ayuntamientos y entidades locales de la provincia de Santa Cruz de Tenerife',
  what: 'Anuncios de la administración local de la provincia: convocatorias de plazas, procesos selectivos y bolsas de empleo de ayuntamientos y organismos.',
  method: 'HTML del sumario diario (ISO-8859-1) + PDF del boletín',
  caveat:
    'El sumario da el título del anuncio, no su texto: no se puede leer el plazo. Cada fila enlaza al sumario y al PDF oficiales del boletín, donde están las bases.',
};

const SECTION_RE = /^[IVX]+\.\s+[A-ZÁÉÍÓÚÑ\s]+$/;
const ITEM_RE = /^[-–]\s+(.*)$/;

/** Una línea es nombre de organismo si va en mayúsculas y no es un anuncio. */
function looksLikeOrganism(line) {
  if (!line || line.length < 4 || line.length > 110) return false;
  if (ITEM_RE.test(line)) return false;
  if (!/[A-ZÁÉÍÓÚÑ]/.test(line)) return false;
  // Todas las letras en mayúsculas y al menos dos palabras.
  return line === line.toUpperCase() && /\s/.test(line.trim());
}

/**
 * Convierte la página del sumario en boletín + anuncios.
 * @returns {{number: string|null, date: string|null, pdf: string|null, items: Array}}
 */
export function parseBopSummary(html) {
  const text = htmlToText(html);
  const lines = text
    .split('\n')
    .map((line) => collapse(line))
    .filter(Boolean);

  const header = lines.find((line) => /SUMARIO DEL BOLET/i.test(line)) ?? '';
  // "SUMARIO DEL BOLET&Iacute;N Nº 140 , DE FECHA 18-11-26" ya decodificado.
  const numberMatch = header.match(/N[ºo°]?\s*(\d+)/i);
  const dateMatch = header.match(/(\d{1,2})-(\d{1,2})-(\d{2,4})/);
  let date = null;
  if (dateMatch) {
    const [, d, m, y] = dateMatch;
    const year = y.length === 2 ? 2000 + Number(y) : Number(y);
    date = `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  const pdfMatch = html.match(/href="([^"]*boletines\/\d{4}\/[^"]*\.pdf)"/i);
  const pdf = pdfMatch ? (pdfMatch[1].startsWith('http') ? pdfMatch[1] : new URL(pdfMatch[1], `${BASE}/bopsc2/`).toString()) : null;

  const items = [];
  let section = '';
  let organism = '';
  let current = null;

  for (const line of lines) {
    if (/^SUMARIO DEL BOLET/i.test(line) || /^BOLETIN OFICIAL/i.test(line)) continue;
    if (/^Descargar Bolet/i.test(line)) continue;

    if (SECTION_RE.test(line)) {
      section = line;
      organism = '';
      current = null;
      continue;
    }

    const itemMatch = line.match(ITEM_RE);
    if (itemMatch) {
      const title = collapse(itemMatch[1]);
      if (title.length < 15) continue;
      current = { section, organism, title };
      items.push(current);
      continue;
    }

    if (looksLikeOrganism(line) && !current) {
      organism = line;
      continue;
    }

    // A veces el organismo va en la misma línea que el primer anuncio.
    if (looksLikeOrganism(line)) {
      organism = line;
    }
  }

  return { number: numberMatch ? numberMatch[1] : null, date, pdf, items };
}

function placeFromOrganism(organism) {
  const norm = normalize(organism);
  if (norm.includes('tenerife')) return 'Tenerife';
  const m = organism.match(/^AYUNTAMIENTO DE (.+)$/i);
  if (m) return m[1];
  return 'Santa Cruz de Tenerife';
}

/**
 * @param {object} opts
 * @param {string[]} opts.dates fechas ISO de la ventana
 * @param {ReturnType<import('./http.mjs').createCache>} opts.cache
 */
export async function collectBop({ dates, cache, log = () => {} }) {
  const stats = { days: 0, daysWithoutBulletin: 0, items: 0, employmentItems: 0, offers: 0, errors: [] };
  const corpus = [];
  const offers = [];
  const seen = new Set();

  for (const date of dates) {
    let html;
    try {
      html = await cache.get(`${SUMMARY}${date}`, () => get(`${SUMMARY}${date}`).then((r) => r.body));
    } catch (error) {
      stats.errors.push(`${date}: ${error.message}`);
      continue;
    }

    if (!/SUMARIO DEL BOLET/i.test(html)) {
      stats.daysWithoutBulletin += 1;
      continue;
    }

    const bulletin = parseBopSummary(html);
    // Las páginas de un día sin boletín devuelven la plantilla vacía: sin
    // número, sin fecha y sin anuncios. No cuentan como boletín leído.
    if (!bulletin.number || !bulletin.date || !bulletin.items.length) {
      stats.daysWithoutBulletin += 1;
      continue;
    }
    stats.days += 1;

    const bulletinDate = bulletin.date;

    for (const item of bulletin.items) {
      stats.items += 1;
      const fingerprint = createHash('sha1').update(normalize(item.title)).digest('hex').slice(0, 8);
      const key = `${bulletin.number ?? bulletinDate}-${fingerprint}`;
      if (seen.has(key)) continue;
      seen.add(key);

      // El BOP es enorme y casi todo son anuncios urbanísticos, de tráfico o
      // de subvenciones: al corpus de verificación solo entra lo que parece
      // empleo, para no inflar el JSON con ruido municipal.
      const employment = isJobOfferNotice(item.title) || /oposici|proceso selectivo|bolsa de (empleo|trabajo)|lista de empleo/i.test(item.title);
      if (!employment || isResultNotice(item.title)) continue;
      stats.employmentItems += 1;

      const organism = item.organism || 'Administración local';
      const base = {
        source: 'bop',
        officialId: `BOP-SCT-${bulletinDate}-${fingerprint}`,
        title: item.title,
        organism,
        scope: 'local-canarias',
        place: placeFromOrganism(organism),
        publishedAt: bulletinDate,
        bulletin: `BOP Santa Cruz de Tenerife núm. ${bulletin.number ?? '—'} · ${bulletinDate}`,
        section: item.section || 'Administración local',
        url: `${SUMMARY}${date}`,
        pdfUrl: bulletin.pdf,
      };
      corpus.push(base);

      const guess = classifyOffer(item.title);
      if (!guess.isIT) continue;
      stats.offers += 1;
      offers.push({
        ...base,
        plazas: extractPlazas(item.title),
        access: extractAccess(item.title),
        grupo: null,
        titulacion: [],
        deadline: null,
        deadlineBasis: 'desconocido',
        deadlineQuote: null,
        deadlineDays: null,
        it: {
          level: guess.level,
          families: guess.families,
          reasons: guess.reasons.slice(0, 6),
          score: guess.score,
          plazaNames: guess.plazaNames ?? [],
        },
        excerpt: item.title,
        hasFullText: false,
      });
    }
  }

  log(`BOP: ${stats.days} boletines, ${stats.employmentItems} anuncios de empleo, ${stats.offers} TIC`);
  return { corpus, offers, stats };
}
