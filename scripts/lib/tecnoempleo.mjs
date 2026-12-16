/**
 * Adaptador de Tecnoempleo: el portal de empleo de informática y
 * telecomunicaciones, filtrado por la provincia de Santa Cruz de Tenerife.
 *
 *   https://www.tecnoempleo.com/ofertas-trabajo/sta.-cruz-de-tenerife?pagina=N
 *
 * Es la fuente TIC natural para Tenerife: unas 315 ofertas activas, todas del
 * sector. La tarjeta del listado ya trae título, empresa, fecha, modalidad,
 * extracto y etiquetas, así que no se piden las fichas (315 peticiones por
 * ejecución no son respetuosas ni hacen falta).
 *
 * `pr=272` es el código de provincia de Santa Cruz de Tenerife; el listado cubre
 * la provincia entera, no solo la capital.
 *
 * Desde el 7 dic también se lee la provincia de Las Palmas (Gran Canaria,
 * Lanzarote y Fuerteventura), con ámbito `canarias`: sale con el filtro
 * «Canarias», no con «Solo Tenerife». Una oferta publicada en las dos provincias
 * se queda con la primera (Tenerife).
 */
import { get, sleep } from './http.mjs';
import { collapse, decodeEntities, excerpt, htmlToText, normalize } from './text.mjs';

const ROOT = 'https://www.tecnoempleo.com/ofertas-trabajo';
const MAX_PAGES = 14;

/** Provincias leídas, en orden: la primera gana si una oferta sale en dos. */
export const TECNOEMPLEO_PROVINCES = [
  { slug: 'sta.-cruz-de-tenerife', name: 'Santa Cruz de Tenerife', scope: 'tenerife' },
  { slug: 'las-palmas', name: 'Las Palmas', scope: 'canarias' },
];
const BASE = `${ROOT}/${TECNOEMPLEO_PROVINCES[0].slug}`;

export function provinceUrl(province, page = 1) {
  const base = `${ROOT}/${province.slug}`;
  return page === 1 ? base : `${base}?pagina=${page}`;
}

export const TECNOEMPLEO_SOURCE = {
  id: 'tecnoempleo',
  label: 'Tecnoempleo',
  longLabel: 'Tecnoempleo · informática y telecomunicaciones en Canarias',
  url: BASE,
  api: `${ROOT}/{provincia}?pagina=N`,
  scope: 'Provincias de Santa Cruz de Tenerife y Las Palmas · sector TIC',
  what: 'Ofertas de empleo de informática y telecomunicaciones publicadas para las dos provincias canarias.',
  method: 'HTML del listado paginado (?pagina=N); la tarjeta trae empresa, fecha, modalidad y extracto',
  caveat:
    'El portal no publica plazo de solicitud: las ofertas aparecen mientras están activas y se enlaza a cada una. La fecha es la de publicación que muestra la tarjeta. Al ser un portal exclusivo del sector, la clasificación TIC viene del propio portal y no de un análisis del texto.',
};

/** Familia del clasificador a partir de la categoría y las etiquetas. */
export function familyFromText(text) {
  const t = normalize(text ?? '');
  if (/ciber|seguridad informatica|pentest|soc\b|siem/.test(t)) return 'ciberseguridad';
  if (/big data|data|datos|machine learning|bi\b|analytics/.test(t)) return 'datos';
  if (/devops|sistemas|infraestructura|cloud|sysadmin|redes|telecomunicaciones/.test(t)) return 'sistemas';
  if (/soporte|helpdesk|microinformatica|tecnico de campo/.test(t)) return 'soporte';
  if (/erp|sap|crm|gestion|analista funcional|proyecto/.test(t)) return 'gestion-tic';
  return 'desarrollo';
}

/** Modalidad tal y como la nombra la tarjeta. */
export function workModeFromBadge(text) {
  const t = normalize(text ?? '');
  if (/hibrid/.test(t)) return 'hibrido';
  if (/remoto|teletrabajo/.test(t)) return 'remoto';
  if (/presencial/.test(t)) return 'presencial';
  return null;
}

/** dd/mm/aaaa -> ISO. */
export function isoFromSpanishDate(text) {
  const match = /(\d{2})\/(\d{2})\/(\d{4})/.exec(text ?? '');
  if (!match) return null;
  const [, day, month, year] = match;
  return `${year}-${month}-${day}`;
}

/** Ofertas de una página del listado. */
export function parseTecnoempleoPage(html) {
  const chunks = html.split(/<a name="rf-/).slice(1);
  const items = [];
  for (const chunk of chunks) {
    const id = (/^([a-f0-9]+)"/i.exec(chunk) ?? [])[1];
    const anchor = /<h3[^>]*>[\s\S]*?<a href="([^"]+)"[^>]*title="([^"]*)"/i.exec(chunk);
    if (!id || !anchor) continue;
    const [, url, titleAttr] = anchor;
    const title = collapse(decodeEntities(titleAttr)) || collapse(htmlToText(anchor[2] ?? ''));
    if (!title) continue;

    const company = (/<a title="Ofertas de Empleo [^"]*"[^>]*>([\s\S]*?)<\/a>/i.exec(chunk) ?? [])[1];
    const body = chunk.replace(/<script[\s\S]*?<\/script>/gi, ' ');
    // La modalidad y la fecha están en dos sitios (móvil y escritorio); basta
    // con la primera aparición de cada una.
    const modeRaw = (/<b>([^<]{3,40})<\/b>\s*(?:-|<br>)/i.exec(body) ?? [])[1] ?? '';
    const dateRaw = (/(\d{2}\/\d{2}\/\d{4})/.exec(body) ?? [])[1] ?? '';
    const excerptRaw = (/<span class="hidden-md-down text-gray-800">([\s\S]*?)<\/span>\s*<\/div>/i.exec(body) ?? [])[1] ?? '';
    const tags = [...body.matchAll(/<span class="badge bg-gray-500[^"]*">([^<]+)<\/span>/gi)].map((m) => collapse(m[1]));
    const category = (/<b>[^<]+<\/b><br>\s*([^<]{2,40}?)\s*<br>/i.exec(body) ?? [])[1];

    items.push({
      id,
      url,
      title,
      company: company ? collapse(htmlToText(company)) : null,
      modeRaw: collapse(modeRaw),
      publishedAt: isoFromSpanishDate(dateRaw),
      text: collapse(htmlToText(excerptRaw)),
      tags: tags.filter(Boolean),
      category: category ? collapse(category) : null,
    });
  }
  return items;
}

export async function collectTecnoempleo({
  cache,
  log = () => {},
  maxPages = MAX_PAGES,
  provinces = TECNOEMPLEO_PROVINCES,
  fetchPage = (url) => get(url).then((response) => response.body),
  pause = () => sleep(200),
} = {}) {
  const stats = { items: 0, pages: 0, errors: [], byProvince: {} };
  const offers = [];
  const corpus = [];
  const seen = new Set();
  const today = new Date().toISOString().slice(0, 10);

  for (const province of provinces) {
    const before = seen.size;
    // Las ofertas en remoto salen en las dos provincias: una página entera ya
    // vista en la otra no es el final. Solo lo es la que repite esta provincia.
    const own = new Set();
    // Un fallo en una provincia no se lleva las demás.
    for (let page = 1; page <= maxPages; page += 1) {
      const url = provinceUrl(province, page);
      let html;
      try {
        html = await cache.get(url, () => fetchPage(url));
      } catch (error) {
        if (page > 1 && error.status === 404) break; // pasada la última página
        stats.errors.push(`${url}: ${error.message}`);
        break;
      }
      stats.pages += 1;
      const parsed = parseTecnoempleoPage(html);
      const repeated = parsed.every((item) => own.has(item.id));
      for (const item of parsed) own.add(item.id);
      const items = parsed.filter((item) => !seen.has(item.id));
      for (const item of items) seen.add(item.id);
      for (const item of items) offers.push(...toRecords(item, province, today, corpus));
      if (parsed.length < 10 || repeated) break; // última página, o una que repite
      await pause();
    }
    stats.byProvince[province.slug] = seen.size - before;
  }

  stats.items = seen.size;
  const parts = provinces.map((p) => `${p.name} ${stats.byProvince[p.slug] ?? 0}`).join(', ');
  log(`Tecnoempleo: ${seen.size} ofertas en ${stats.pages} páginas (${parts})`);
  return { offers, corpus, stats };
}

/** La oferta y su fila del corpus; devuelve la oferta en una lista. */
function toRecords(item, province, today, corpus) {
  const family = familyFromText(`${item.category ?? ''} ${item.tags.join(' ')} ${item.title}`);
  const base = {
    source: 'tecnoempleo',
    officialId: `TEC-${item.id}`,
    title: item.title,
    organism: item.company ?? 'Empresa no indicada',
    scope: province.scope,
    place: `Provincia de ${province.name}`,
    publishedAt: item.publishedAt,
    firstSeenAt: today,
    bulletin: 'Tecnoempleo',
    section: item.category ?? 'Informática y telecomunicaciones',
    url: item.url,
    pdfUrl: null,
    kind: 'privada',
    workMode: workModeFromBadge(item.modeRaw),
    openByPortal: true,
  };
  corpus.push(base);
  return [{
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
      families: [family],
      reasons: [
        { term: item.category ?? 'portal TIC', family, where: 'titulo', weight: 5 },
        ...item.tags.slice(0, 2).map((tag) => ({ term: tag, family, where: 'texto', weight: 3 })),
      ],
      score: 15,
      plazaNames: [],
    },
    excerpt: excerpt(item.text, 420) || `Oferta de ${family} en ${base.organism}.`,
    hasFullText: Boolean(item.text),
  }];
}
