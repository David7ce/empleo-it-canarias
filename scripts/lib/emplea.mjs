/**
 * Adaptador de Cabildo Emplea (empleo privado en Tenerife).
 *
 * Fuente: portal de intermediación laboral de FIFEDE / Cabildo de Tenerife.
 *   https://cabildoemplea.es/categoria/ofertas-de-empleo
 *
 * No publica boletín ni plazo: es un tablón vivo de ofertas de empresa
 * (y alguna administración) con lugar, fecha relativa ("hace 9 horas") y una
 * descripción. Por eso esta fuente añade el empleo que el resto no cubre, pero
 * su fecha es la que el portal declara y su plazo, si lo hay, solo se puede
 * leer en el anuncio.
 *
 * Paginación real: `?pag=N` (no `page=N`, que el portal ignora). Hay unas 144
 * ofertas en 12 páginas en el momento de escribir esto.
 */
import { get, sleep } from './http.mjs';
import { classifyOffer } from './classify.mjs';
import { collapse, decodeEntities, excerpt, htmlToText, normalize } from './text.mjs';

const PORTAL = 'https://cabildoemplea.es';
const LIST = `${PORTAL}/categoria/ofertas-de-empleo`;
const MAX_PAGES = 20;

export const EMPLEA_SOURCE = {
  id: 'emplea',
  label: 'Cabildo Emplea',
  longLabel: 'Cabildo Emplea (FIFEDE, Cabildo de Tenerife)',
  url: LIST,
  api: LIST,
  scope: 'Tenerife · empleo privado',
  what: 'Ofertas de empleo de empresas de Tenerife publicadas en el portal de intermediación del Cabildo.',
  method: 'HTML del listado paginado (?pag=N) y de cada anuncio',
  caveat:
    'El portal no publica plazo ni modalidad: la fecha es la relativa que muestra («hace 3 días») y el plazo, si existe, aparece en el anuncio o se pregunta a la empresa. No se deduce nada que el anuncio no diga.',
};

/** Texto de la primera captura de un patrón, como entidad decodificada. */
function firstText(html, re) {
  const match = re.exec(html);
  return match ? collapse(decodeEntities(htmlToText(match[1]))) : null;
}

/** Anuncios del listado, con su id, slug y título. */
export function parseEmpleaList(html) {
  const items = new Map();
  const re = /<a[^>]+href="\/anuncio\/(\d+)\/([^"]+)"[^>]*>([\s\S]{0,1600}?)<div class="titulo">([\s\S]*?)<\/div>/g;
  let match;
  while ((match = re.exec(html))) {
    const [, id, slug, , titleHtml] = match;
    const title = collapse(decodeEntities(htmlToText(titleHtml)));
    if (!title || items.has(id)) continue;
    items.set(id, { id, slug, title, url: `${PORTAL}/anuncio/${id}/${slug}` });
  }
  return [...items.values()];
}

/** Ficha de un anuncio: título, tipo, datos (fecha y lugar), empresa y texto. */
export function parseEmpleaDetail(html) {
  const title = firstText(html, /<h1 class="title">([\s\S]*?)<\/h1>/);
  const type = firstText(html, /<h1 class="type">([\s\S]*?)<\/h1>/);
  const datos = firstText(html, /<div class="datos">([\s\S]*?)<\/div>/);
  const employer = firstText(
    html,
    /<div class="info-empresa">[\s\S]*?<div class="nombre">([\s\S]*?)<\/div>/,
  );
  const descriptionHtml = (/<div class="description">([\s\S]*?)<\/div>/.exec(html) ?? [])[1] ?? '';
  const description = collapse(htmlToText(descriptionHtml).replace(/&nbsp;/gi, ' '));

  // "Ofertas de empleo - hace 9 horas - Guía de Isora - 25 veces visto"
  const parts = (datos ?? '').split(' - ').map((part) => part.trim());
  const relative = parts.length >= 2 ? parts[1] : null;
  const place = parts.length >= 3 ? parts[2] : null;

  return { title, type, datos, relative, place, employer, description };
}

const RELATIVE_UNITS = {
  minuto: 0,
  minutos: 0,
  hora: 0,
  horas: 0,
  dia: 1,
  dias: 1,
  semana: 7,
  semanas: 7,
  mes: 30,
  meses: 30,
  ano: 365,
  anos: 365,
};

/**
 * Fecha de publicación a partir de lo que muestra el portal: "hace 9 horas",
 * "hace 3 días", "ayer", "hoy" o una fecha explícita. Si no se entiende, null.
 */
export function parseRelativeDate(text, now = new Date()) {
  if (!text) return null;
  const t = normalize(text);
  const iso = (daysAgo) => {
    const date = new Date(now.getTime() - daysAgo * 86400000);
    return date.toISOString().slice(0, 10);
  };

  const relative = /hace\s+(\d+)\s*([a-z]+)/.exec(t);
  if (relative) {
    const unit = RELATIVE_UNITS[relative[2]];
    if (unit != null) return iso(Number(relative[1]) * unit);
    return null;
  }
  if (/\bayer\b/.test(t)) return iso(1);
  if (/\bhoy\b/.test(t)) return iso(0);

  // Fecha explícita escrita como se escribe: 12/11/2026, 12-11-2026, 12.11.2026.
  const absolute = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(text);
  if (absolute) {
    const [, day, month, year] = absolute;
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  return null;
}

/** "Empresas" es empleo privado; el resto se deja sin afirmar si no se sabe. */
export function kindFromType(type) {
  if (!type) return null;
  const t = normalize(type);
  if (/empresa/.test(t)) return 'privada';
  if (/administracion|publica|ayuntamiento|cabildo/.test(t)) return 'publica';
  return null;
}

/**
 * Modalidad, solo si el anuncio la nombra. El portal no tiene un campo para
 * esto, así que se lee del texto y se queda en null cuando no se dice.
 */
export function detectWorkMode(text) {
  const t = normalize(text ?? '');
  if (/\bteletrabajo\b|\bremoto\b|\ba distancia\b|\bdesde casa\b/.test(t)) {
    return /\bhibrid|\bmixto|\bparcial/.test(t) ? 'hibrido' : 'remoto';
  }
  if (/\bhibrid|\bmixto\b/.test(t)) return 'hibrido';
  if (/\bpresencial\b/.test(t)) return 'presencial';
  return null;
}

/** Plazo del anuncio, solo si el texto da una fecha final explícita. */
export function detectDeadline(text) {
  const t = normalize(text ?? '');
  const match =
    /(?:hasta el|antes del|plazo[^.]{0,40}?hasta el)\s+(\d{1,2})\s*(?:de\s*)?([a-z]+)?\s*(?:de\s*)?(\d{4})/.exec(t);
  if (!match) return null;
  const months = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
  ];
  const [, day, monthName, year] = match;
  const month = monthName ? months.indexOf(monthName) + 1 : 0;
  if (!month) return null;
  return `${year}-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`;
}

/**
 * Recorre el tablón y devuelve ofertas TIC y corpus.
 *
 * Cada anuncio se pide una vez por ejecución como máximo y queda en caché de
 * disco: el detalle es lo que permite clasificar (el título solo no basta).
 */
export async function collectEmplea({
  cache,
  log = () => {},
  maxDetail = 200,
  now = new Date(),
  maxPages = MAX_PAGES,
} = {}) {
  const stats = { items: 0, pages: 0, details: 0, itCandidates: 0, errors: [] };
  const offers = [];
  const corpus = [];
  const seenIds = new Set();

  for (let page = 1; page <= maxPages; page += 1) {
    const url = page === 1 ? LIST : `${LIST}?pag=${page}`;
    let html;
    try {
      html = await cache.get(url, () => get(url).then((response) => response.body));
    } catch (error) {
      stats.errors.push(`${url}: ${error.message}`);
      break;
    }
    stats.pages += 1;
    const items = parseEmpleaList(html);
    const fresh = items.filter((item) => !seenIds.has(item.id));
    if (!fresh.length) break;
    for (const item of fresh) seenIds.add(item.id);

    for (const item of fresh) {
      if (stats.details >= maxDetail) break;
      let detailHtml;
      try {
        detailHtml = await cache.get(item.url, () => get(item.url).then((response) => response.body));
        stats.details += 1;
      } catch (error) {
        stats.errors.push(`${item.url}: ${error.message}`);
        continue;
      }
      const detail = parseEmpleaDetail(detailHtml);
      const title = detail.title || item.title;
      const text = detail.description || '';
      const publishedAt = parseRelativeDate(detail.relative, now);
      const base = {
        source: 'emplea',
        officialId: `EMP-${item.id}`,
        title,
        organism: detail.employer ?? 'Empresa no indicada',
        scope: 'tenerife',
        place: detail.place ?? 'Tenerife',
        publishedAt,
        firstSeenAt: now.toISOString().slice(0, 10),
        bulletin: 'Cabildo Emplea',
        section: 'Ofertas de empleo',
        url: item.url,
        pdfUrl: null,
        kind: kindFromType(detail.type),
        workMode: detectWorkMode(`${title} ${text}`),
        openByPortal: true,
      };
      corpus.push(base);

      const guess = classifyOffer(title, text);
      if (!guess.isIT) continue;
      stats.itCandidates += 1;
      offers.push({
        ...base,
        plazas: null,
        access: 'libre',
        grupo: null,
        titulacion: [],
        deadline: detectDeadline(text),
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
        excerpt: excerpt(text, 420),
        hasFullText: Boolean(text),
      });
    }

    if (fresh.length < 10) break; // última página
    await sleep(150);
  }

  stats.items = seenIds.size;
  log(`Cabildo Emplea: ${seenIds.size} ofertas en ${stats.pages} páginas, ${offers.length} TIC`);
  return { offers, corpus, stats };
}
