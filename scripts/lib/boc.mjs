/**
 * Adaptador del BOC (Boletín Oficial de Canarias), la publicación oficial del
 * Gobierno de Canarias. Es también donde se anuncian las plazas de los cabildos
 * y ayuntamientos canarios.
 *
 * Fuente: archivo oficial por año + página de cada boletín.
 *   https://www.gobiernodecanarias.org/boc/archivo/{AAAA}
 *   https://www.gobiernodecanarias.org/boc/{AAAA}/{NNN}
 * El texto completo se toma de la versión HTML no oficial de cada disposición
 * (la que el propio BOC enlaza como "Versión HTML").
 */
import { get, HttpError } from './http.mjs';
import { classifyOffer, isEmploymentNotice, isJobOfferNotice, isResultNotice } from './classify.mjs';
import { extractAccess, extractDeadline, extractGrupo, extractPlazas, extractTitulacion } from './parse.mjs';
import { collapse, excerpt, htmlToText, isoDate, monthFromName, normalize } from './text.mjs';

const BASE = 'https://www.gobiernodecanarias.org';

export const BOC_SOURCE = {
  id: 'boc',
  label: 'BOC',
  longLabel: 'Boletín Oficial de Canarias',
  url: 'https://www.gobiernodecanarias.org/boc/',
  api: 'https://www.gobiernodecanarias.org/boc/archivo/{AAAA}',
  scope: 'Gobierno de Canarias, cabildos, ayuntamientos y universidades públicas canarias',
  what: 'Anuncios de la sección II (autoridades y personal): oposiciones, concursos y procesos selectivos de la administración canaria y local.',
  method: 'HTML oficial del boletín (archivo anual + sumario diario)',
  caveat: 'El plazo se calcula descontando fines de semana y los festivos de Canarias y Tenerife; los festivos locales del municipio no se descuentan.',
};

const TOKEN =
  /<h4[^>]*>([\s\S]*?)<\/h4>|<h3[^>]*class="[^"]*titboc[^"]*"[^>]*>([\s\S]*?)<\/h3>|<h5[^>]*>([\s\S]*?)<\/h5>|<li[^>]*>([\s\S]*?)<\/li>/gi;

function plain(html) {
  return collapse(htmlToText(html));
}

/** 2026-11-19 -> 19/11/2026 */
function formatShortDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** Extrae del archivo anual los boletines con su número y fecha. */
export function parseArchive(html, year) {
  const out = [];
  const re = /href="\/boc\/(\d{4})\/(\d{3})\/(?:index\.html)?"[^>]*>([\s\S]{0,160}?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const [, y, num, label] = m;
    const text = plain(label);
    const dm = text.match(/(\d{1,2})\s+de\s+([a-záéíóúñ]+)\s+de\s+(\d{4})/i);
    if (!dm) continue;
    const date = isoDate(Number(dm[3]), monthFromName(dm[2]), Number(dm[1]));
    if (!date) continue;
    out.push({ year: Number(y), number: num, date, label: text });
  }
  // Algunos enlaces aparecen dos veces (versión index y sin index).
  const seen = new Set();
  return out.filter((b) => {
    const key = `${b.year}/${b.number}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Convierte la página de un boletín en una lista de disposiciones. */
export function parseBulletin(html, { year, number, date }) {
  const items = [];
  let section = '';
  let subsection = '';
  let organism = '';
  let m;
  const re = new RegExp(TOKEN.source, 'gi');

  while ((m = re.exec(html))) {
    const [, h4, h3, h5, li] = m;
    if (h4 != null) {
      section = plain(h4);
      subsection = '';
      organism = '';
      continue;
    }
    if (h3 != null) {
      subsection = plain(h3);
      continue;
    }
    if (h5 != null) {
      organism = plain(h5);
      continue;
    }
    if (!li) continue;

    const cveMatch = li.match(/BOC-[A-Z]-\d{4}-\d{3}-\d+/i);
    if (!cveMatch) continue;
    const cve = cveMatch[0].toUpperCase();

    const anchors = [...li.matchAll(/<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)].map(([, href, inner]) => ({
      href,
      text: plain(inner),
    }));
    const titleAnchor = anchors
      .filter((a) => a.text.length > 15 && !/^(versi[oó]n html|firma electr[oó]nica|descargar|pdf)$/i.test(a.text))
      .sort((a, b) => b.text.length - a.text.length)[0];
    if (!titleAnchor) continue;

    const htmlPreview = anchors.find((a) => /\/boc\/\d{4}\/\d{3}\/\d+\.html$/i.test(a.href));
    const pdf = anchors.find((a) => /\.pdf$/i.test(a.href));
    const number_match = li.match(/<b>(\d+)<\/b>/i);

    items.push({
      cve,
      number: number_match ? number_match[1] : cve.split('-').pop(),
      title: titleAnchor.text,
      section,
      subsection,
      organism,
      date,
      year,
      bulletinNumber: number,
      url: htmlPreview ? `${BASE}${htmlPreview.href}` : `https://www.gobiernodecanarias.org/boc/${year}/${number}`,
      pdfUrl: pdf ? (pdf.href.startsWith('http') ? pdf.href : `${BASE}${pdf.href}`) : null,
    });
  }
  return items;
}

export async function collectBoc({ dates, cache, maxTextFetches = 400, log = () => {} }) {
  const stats = { bulletins: 0, items: 0, itCandidates: 0, textFetched: 0, errors: [], daysWithoutBulletin: 0 };
  const corpus = [];
  const offers = [];
  const wanted = new Set(dates);
  const years = [...new Set(dates.map((d) => Number(d.slice(0, 4))))];

  const bulletins = [];
  for (const year of years) {
    try {
      const html = await cache.get(`${BASE}/boc/archivo/${year}`, () =>
        get(`${BASE}/boc/archivo/${year}`).then((r) => r.body),
      );
      bulletins.push(...parseArchive(html, year).filter((b) => wanted.has(b.date)));
    } catch (error) {
      stats.errors.push(`archivo ${year}: ${error.message}`);
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const inWindow = bulletins.filter((b) => b.date <= today);
  stats.daysWithoutBulletin = Math.max(0, dates.length - inWindow.length);
  let budget = maxTextFetches;

  for (const bulletin of inWindow.sort((a, b) => a.date.localeCompare(b.date))) {
    const url = `${BASE}/boc/${bulletin.year}/${bulletin.number}`;
    let html;
    try {
      html = await cache.get(url, () => get(url).then((r) => r.body));
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) continue;
      stats.errors.push(`${url}: ${error.message}`);
      continue;
    }
    stats.bulletins += 1;

    for (const item of parseBulletin(html, bulletin)) {
      stats.items += 1;
      const base = {
        source: 'boc',
        officialId: item.cve,
        title: item.title,
        organism: item.organism || item.section || 'Gobierno de Canarias',
        scope: 'canarias',
        place: 'Canarias',
        publishedAt: item.date,
        bulletin: `BOC núm. ${item.bulletinNumber} · ${formatShortDate(item.date)}`,
        section: [item.section, item.subsection].filter(Boolean).join(' · '),
        url: item.url,
        pdfUrl: item.pdfUrl,
      };
      // Todo lo publicado va al corpus de verificación; a la lista de ofertas
      // solo entra lo que es una convocatoria abierta.
      corpus.push(base);

      // En la subsección "Oposiciones y concursos" se lee el texto completo de
      // cada anuncio: el nombre de la plaza casi nunca está en el título, y es
      // la prueba que decide si la convocatoria es del sector TIC.
      const editorial = /oposiciones\s+y\s+concursos/i.test(item.subsection || '');
      const titleLooksLikeOffer = isJobOfferNotice(item.title);
      if (!editorial && !isEmploymentNotice(item.title) && !titleLooksLikeOffer) continue;
      if (isResultNotice(item.title)) continue;
      if (budget <= 0) continue;

      budget -= 1;
      stats.textFetched += 1;

      let body = '';
      if (!/pdf$/i.test(item.url)) {
        try {
          body = await cache.get(item.url, () => get(item.url).then((r) => r.body)).then(htmlToText);
        } catch (error) {
          stats.errors.push(`${item.url}: ${error.message}`);
        }
      }

      const guess = classifyOffer(item.title, body);
      const hasSolicitudes = /presentaci[oó]n de (?:solicitudes|instancias)/i.test(body);
      const isOffer = titleLooksLikeOffer || hasSolicitudes;
      if (!isOffer || !guess.isIT) continue;

      stats.itCandidates += 1;
      offers.push(buildOffer(base, item.title, body, guess));
    }
  }

  log(`BOC: ${stats.bulletins} boletines, ${stats.items} anuncios de empleo, ${offers.length} TIC`);
  return { corpus, offers, stats };
}

function buildOffer(base, title, body, guess) {
  const deadline = extractDeadline(body, base.publishedAt);
  return {
    ...base,
    plazas: extractPlazas(title, body),
    access: extractAccess(title, body),
    grupo: extractGrupo(title, body),
    titulacion: extractTitulacion(body || title),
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
    excerpt: excerpt(findRequirements(body) || body || title, 420),
    hasFullText: Boolean(body),
  };
}

function findRequirements(text) {
  if (!text) return '';
  const flat = text.replace(/\s+/g, ' ');
  const m = flat.match(/(?:requisitos?(?: de los aspirantes| de las personas aspirantes)?|titulaci[oó]n(?: requerida| exigida)?)[:\s]([\s\S]{0,900})/i);
  if (m) return m[1];
  const idx = normalize(flat).indexOf('titulacion');
  if (idx > -1) return flat.slice(idx, idx + 700);
  return '';
}
