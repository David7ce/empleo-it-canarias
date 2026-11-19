/**
 * Adaptador del Cabildo de Tenerife.
 *
 * Fuente: portal institucional, página de convocatorias de empleo público
 * abiertas. Cada convocatoria enlaza a su trámite en la sede electrónica.
 *   https://tenerife.es/convocatorias-de-empleo-publico
 *
 * La sede (sede.tenerife.es) es una aplicación Angular y no publica el detalle
 * en HTML: por eso aquí se indexa el título y el enlace oficial, y la fecha de
 * publicación se sustituye por "detectada el", que es lo que la app puede
 * afirmar. El plazo de cada convocatoria se consulta en su trámite.
 */
import { get } from './http.mjs';
import { classifyOffer } from './classify.mjs';
import { extractAccess, extractPlazas } from './parse.mjs';
import { collapse, htmlToText } from './text.mjs';

const PORTAL = 'https://tenerife.es/convocatorias-de-empleo-publico';

export const CABILDO_SOURCE = {
  id: 'cabildo',
  label: 'Cabildo Tenerife',
  longLabel: 'Cabildo Insular de Tenerife',
  url: PORTAL,
  api: PORTAL,
  scope: 'Cabildo Insular de Tenerife',
  what: 'Convocatorias de empleo público abiertas del Cabildo, enlazadas a su trámite en la sede electrónica.',
  method: 'HTML del portal institucional (listado de convocatorias abiertas)',
  caveat:
    'El portal no publica la fecha de la convocatoria ni el plazo: se muestra la fecha en que la app la detectó y el enlace a la sede, que es la única fuente válida para presentarse. Cuando el listado solo muestra «Grupo A/E», el título se reconstruye del enlace y puede perder acentos.',
};

/** Título legible a partir del slug del trámite de la sede. */
export function titleFromSlug(slug) {
  let decoded = slug;
  try {
    decoded = decodeURIComponent(slug);
  } catch {
    /* slug ya decodificado */
  }
  return collapse(
    decoded
      .replace(/&nbsp;/gi, ' ')
      .replace(/[-_,]+/g, ' ')
      .replace(/\s+/g, ' '),
  ).trim();
}

/** Extrae los trámites de empleo público del listado de convocatorias. */
export function parseCabildoPage(html) {
  // El listado repite cada trámite en varios enlaces (título, "Grupo A",
  // botón de acceso). El texto más largo es el título real, con sus acentos.
  const labels = new Map();
  const anchorRe = /<a[^>]*href="(https:\/\/sede\.tenerife\.es\/es\/tramites\/(\d+)-[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
  let a;
  while ((a = anchorRe.exec(html))) {
    const [, href, id, inner] = a;
    const text = collapse(htmlToText(inner).replace(/&nbsp;/gi, ' '));
    const prev = labels.get(id);
    if (!prev || text.length > prev.text.length) labels.set(id, { text, href });
  }

  const found = new Map();
  const re = /https:\/\/sede\.tenerife\.es\/es\/tramites\/(\d+)-([^"?#]+)/gi;
  let m;
  while ((m = re.exec(html))) {
    const [, id, slug] = m;
    if (found.has(id)) continue;
    const fromAnchor = labels.get(id);
    const title =
      fromAnchor && fromAnchor.text.length >= 25 && /convocatoria|plaza|proceso|provisi/i.test(fromAnchor.text)
        ? fromAnchor.text
        : titleFromSlug(slug);
    if (title.length < 12) continue;
    found.set(id, {
      id,
      title,
      url: `https://sede.tenerife.es/es/tramites/${id}-${slug}`,
    });
  }
  return [...found.values()];
}

/**
 * @param {object} opts
 * @param {Map<string,string>} opts.seen ids ya vistos -> fecha en que se vieron por primera vez
 */
export async function collectCabildo({ cache, seen = new Map(), log = () => {} }) {
  const stats = { items: 0, itCandidates: 0, errors: [] };
  const offers = [];
  const corpus = [];
  const today = new Date().toISOString().slice(0, 10);

  let html;
  try {
    html = await cache.get(PORTAL, () => get(PORTAL).then((r) => r.body));
  } catch (error) {
    stats.errors.push(`${PORTAL}: ${error.message}`);
    return { offers, corpus, stats, seen };
  }

  const items = parseCabildoPage(html);
  stats.items = items.length;

  for (const item of items) {
    const firstSeenAt = seen.get(item.id) ?? today;
    seen.set(item.id, firstSeenAt);

    const base = {
      source: 'cabildo',
      officialId: `TFE-${item.id}`,
      title: item.title,
      organism: 'Cabildo Insular de Tenerife',
      scope: 'tenerife',
      place: 'Tenerife',
      publishedAt: null,
      firstSeenAt,
      bulletin: 'Portal de convocatorias del Cabildo',
      section: 'Convocatorias de empleo público abiertas',
      url: item.url,
      pdfUrl: null,
      openByPortal: true,
    };
    corpus.push(base);

    const guess = classifyOffer(item.title);
    if (!guess.isIT) continue;
    stats.itCandidates += 1;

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
      excerpt: htmlToText(item.title),
      hasFullText: false,
    });
  }

  log(`Cabildo: ${items.length} convocatorias abiertas, ${offers.length} TIC`);
  return { offers, corpus, stats, seen };
}
