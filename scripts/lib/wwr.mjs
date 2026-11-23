/**
 * Adaptador de We Work Remotely (RSS de programación).
 *
 * Fuente: feed RSS público de la categoría de programación.
 *   https://weworkremotely.com/categories/remote-programming-jobs.rss
 *
 * Cada item trae empresa y puesto en el título («Empresa: Puesto»), la región en
 * `<region>` y la descripción en HTML. Solo se quedan las que admiten trabajar
 * desde España o Europa, con el mismo criterio que Remotive.
 */
import { get, sleep } from './http.mjs';
import { isReachableFromSpain } from './remotive.mjs';
import { collapse, decodeEntities, excerpt, htmlToText, normalize } from './text.mjs';

const ENDPOINT = 'https://weworkremotely.com/categories/remote-programming-jobs.rss';

export const WWR_SOURCE = {
  id: 'wwr',
  label: 'WWR (remoto)',
  longLabel: 'We Work Remotely · programación en remoto',
  url: 'https://weworkremotely.com/remote-jobs',
  api: ENDPOINT,
  scope: 'Remoto · se puede hacer desde Canarias',
  what: 'Ofertas remotas de programación publicadas en We Work Remotely.',
  method: 'Feed RSS público, filtrado por región',
  caveat:
    'Igual que Remotive: es empleo remoto que admite trabajar desde aquí según la región que declara el anuncio, no empleo publicado en Canarias. La fecha es la del feed.',
};

/** Valor de la primera etiqueta del item; sin CDATA ni entidades. */
function tag(item, name) {
  const match = new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i').exec(item);
  if (!match) return null;
  return collapse(decodeEntities(match[1].replace(/<!\[CDATA\[|\]\]>/g, '')));
}

/** «Empresa: Puesto» -> { company, title }. Sin dos puntos, el título va entero. */
export function splitCompany(title) {
  const text = collapse(title ?? '');
  const index = text.indexOf(':');
  if (index < 1) return { company: null, title: text };
  return {
    company: text.slice(0, index).trim(),
    title: text.slice(index + 1).trim() || text,
  };
}

/** Familia TIC a partir de la categoría del feed. */
export function familyFromCategory(category) {
  const t = normalize(category ?? '');
  if (/devops|sysadmin|system|infra/.test(t)) return 'sistemas';
  if (/data|machine learning|analytics/.test(t)) return 'datos';
  if (/security/.test(t)) return 'ciberseguridad';
  if (/design/.test(t)) return null;
  return 'desarrollo';
}

export function parseWwr(xml) {
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].map((m) => m[1]);
  const out = [];
  for (const item of items) {
    const rawTitle = tag(item, 'title');
    if (!rawTitle) continue;
    const { company, title } = splitCompany(rawTitle);
    const link = tag(item, 'link');
    if (!link) continue;
    const region = tag(item, 'region');
    const category = tag(item, 'category');
    const pubDate = tag(item, 'pubDate');
    const date = pubDate ? new Date(pubDate) : null;
    out.push({
      title,
      company,
      url: link,
      region,
      category,
      family: familyFromCategory(category),
      publishedAt: date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : null,
      text: collapse(htmlToText(tag(item, 'description') ?? '')),
      guid: tag(item, 'guid'),
    });
  }
  return out;
}

export async function collectWwr({ cache, log = () => {}, maxOffers = 40 }) {
  const stats = { items: 0, kept: 0, errors: [] };
  const offers = [];
  const corpus = [];

  let xml;
  try {
    xml = await cache.get(ENDPOINT, () =>
      get(ENDPOINT, { accept: 'application/rss+xml, application/xml' }).then((r) => r.body),
    );
  } catch (error) {
    stats.errors.push(`${ENDPOINT}: ${error.message}`);
    return { offers, corpus, stats };
  }

  const items = parseWwr(xml);
  stats.items = items.length;

  for (const item of items) {
    if (!item.family) continue;
    if (!isReachableFromSpain(item.region)) continue;

    const base = {
      source: 'wwr',
      officialId: `WWR-${item.guid ?? item.url}`,
      title: item.title,
      organism: item.company ?? 'Empresa no indicada',
      scope: 'remoto',
      place: item.region,
      publishedAt: item.publishedAt,
      firstSeenAt: new Date().toISOString().slice(0, 10),
      bulletin: 'We Work Remotely',
      section: `Remoto · ${item.category ?? 'programación'}`,
      url: item.url,
      pdfUrl: null,
      kind: 'privada',
      workMode: 'remoto',
      openByPortal: false,
    };
    corpus.push(base);
    offers.push({
      ...base,
      plazas: null,
      access: 'libre',
      grupo: null,
      titulacion: [],
      deadline: null,
      deadlineBasis: 'desconocido',
      deadlineQuote: null,
      deadlineDays: null,
      it: {
        level: 'confirmado',
        families: [item.family],
        reasons: [{ term: item.category ?? 'programación', family: item.family, where: 'titulo', weight: 5 }],
        score: 15,
        plazaNames: [],
      },
      excerpt: excerpt(item.text, 420),
      hasFullText: Boolean(item.text),
    });
  }

  offers.sort((a, b) => String(b.publishedAt ?? '').localeCompare(String(a.publishedAt ?? '')));
  const kept = offers.slice(0, maxOffers);
  stats.kept = kept.length;
  log(`WWR: ${stats.items} ofertas, ${kept.length} accesibles desde España`);
  await sleep(0);
  return { offers: kept, corpus, stats };
}
