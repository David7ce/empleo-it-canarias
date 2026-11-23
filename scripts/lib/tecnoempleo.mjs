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
 */
import { get, sleep } from './http.mjs';
import { collapse, decodeEntities, excerpt, htmlToText, normalize } from './text.mjs';

const BASE = 'https://www.tecnoempleo.com/ofertas-trabajo/sta.-cruz-de-tenerife';
const MAX_PAGES = 14;

export const TECNOEMPLEO_SOURCE = {
  id: 'tecnoempleo',
  label: 'Tecnoempleo',
  longLabel: 'Tecnoempleo · informática y telecomunicaciones en Santa Cruz de Tenerife',
  url: BASE,
  api: `${BASE}?pagina=N`,
  scope: 'Santa Cruz de Tenerife · sector TIC',
  what: 'Ofertas de empleo de informática y telecomunicaciones publicadas para la provincia de Santa Cruz de Tenerife.',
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

export async function collectTecnoempleo({ cache, log = () => {}, maxPages = MAX_PAGES } = {}) {
  const stats = { items: 0, pages: 0, errors: [] };
  const offers = [];
  const corpus = [];
  const seen = new Set();
  const today = new Date().toISOString().slice(0, 10);

  for (let page = 1; page <= maxPages; page += 1) {
    const url = page === 1 ? BASE : `${BASE}?pagina=${page}`;
    let html;
    try {
      html = await cache.get(url, () => get(url).then((response) => response.body));
    } catch (error) {
      stats.errors.push(`${url}: ${error.message}`);
      break;
    }
    stats.pages += 1;
    const items = parseTecnoempleoPage(html).filter((item) => !seen.has(item.id));
    if (!items.length) break;
    for (const item of items) seen.add(item.id);

    for (const item of items) {
      const family = familyFromText(`${item.category ?? ''} ${item.tags.join(' ')} ${item.title}`);
      const base = {
        source: 'tecnoempleo',
        officialId: `TEC-${item.id}`,
        title: item.title,
        organism: item.company ?? 'Empresa no indicada',
        scope: 'tenerife',
        place: 'Provincia de Santa Cruz de Tenerife',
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
      });
    }

    if (items.length < 10) break; // última página
    await sleep(200);
  }

  stats.items = seen.size;
  log(`Tecnoempleo: ${seen.size} ofertas en ${stats.pages} páginas`);
  return { offers, corpus, stats };
}
