/**
 * Adaptador de Remotive: empleo remoto del sector TIC.
 *
 * Fuente: API pública de Remotive (JSON, sin clave).
 *   https://remotive.com/api/remote-jobs
 *
 * Cubre lo que un boletín no puede: puestos que se hacen en remoto y por tanto
 * se pueden desempeñar desde Canarias. Solo se quedan las categorías TIC y los
 * puestos cuyo ámbito admita trabajar desde España o Europa; los que exigen
 * residencia en EE. UU. o Canadá se descartan, porque desde aquí no son una
 * opción real.
 */
import { get, sleep } from './http.mjs';
import { collapse, excerpt, htmlToText, normalize } from './text.mjs';

const ENDPOINT = 'https://remotive.com/api/remote-jobs';

/**
 * Categorías de la API que son sector TIC, con su familia del clasificador.
 * Ojo: la API devuelve la etiqueta legible («Software Development»), no un slug.
 */
export const REMOTIVE_CATEGORIES = {
  'Software Development': 'desarrollo',
  'Data and Analytics': 'datos',
  'Information Technology': 'sistemas',
  DevOps: 'sistemas',
  QA: 'soporte',
  Product: 'gestion-tic',
};

/**
 * Ámbitos que permiten trabajar desde Canarias. Primero se busca una señal
 * positiva (Europa, España, mundial): una oferta «LATAM, Europe, USA» sí vale
 * aunque nombre países donde no estamos. Solo se descarta si no hay ninguna
 * señal positiva y sí una región ajena.
 */
export function isReachableFromSpain(location) {
  const t = normalize(location ?? '');
  if (!t) return true;
  if (/\b(worldwide|anywhere|global|europe|emea|spain|espana|remote)\b/.test(t)) return true;
  if (/\b(usa|united states|us only|canada|latam|brazil|mexico|india|asia|australia|africa)\b/.test(t)) {
    return false;
  }
  return true;
}

export const REMOTIVE_SOURCE = {
  id: 'remotive',
  label: 'Remotive (remoto)',
  longLabel: 'Remotive · ofertas remotas del sector TIC',
  url: 'https://remotive.com/remote-jobs',
  api: ENDPOINT,
  scope: 'Remoto · se puede hacer desde Canarias',
  what: 'Ofertas remotas de desarrollo, datos, sistemas y QA publicadas en Remotive.',
  method: 'API pública JSON (sin clave), filtrada por categoría y ámbito geográfico',
  caveat:
    'No es empleo publicado en Canarias: es empleo remoto que admite trabajar desde aquí según el ámbito que declara el anuncio. La modalidad y el salario son los que publica cada empresa; el plazo de solicitud cambia sin aviso en el anuncio original.',
};

function isoDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

export async function collectRemotive({ cache, log = () => {}, maxOffers = 60 } = {}) {
  const stats = { items: 0, kept: 0, errors: [] };
  const offers = [];
  const corpus = [];

  let payload;
  try {
    payload = JSON.parse(
      await cache.get(ENDPOINT, () => get(ENDPOINT, { accept: 'application/json' }).then((r) => r.body)),
    );
  } catch (error) {
    stats.errors.push(`${ENDPOINT}: ${error.message}`);
    return { offers, corpus, stats };
  }

  const jobs = Array.isArray(payload?.jobs) ? payload.jobs : [];
  stats.items = jobs.length;

  for (const job of jobs) {
    const family = REMOTIVE_CATEGORIES[job.category];
    if (!family) continue;
    if (!isReachableFromSpain(job.candidate_required_location)) continue;
    if (!job.title || !job.url) continue;

    const text = collapse(htmlToText(job.description ?? ''));
    const base = {
      source: 'remotive',
      officialId: `REM-${job.id ?? job.url}`,
      title: collapse(job.title),
      organism: collapse(job.company_name ?? 'Empresa no indicada'),
      scope: 'remoto',
      place: job.candidate_required_location ? collapse(job.candidate_required_location) : null,
      publishedAt: isoDate(job.publication_date),
      firstSeenAt: new Date().toISOString().slice(0, 10),
      bulletin: 'Remotive',
      section: `Remoto · ${job.category ?? 'TIC'}`,
      url: job.url,
      pdfUrl: null,
      kind: 'privada',
      workMode: 'remoto',
      openByPortal: false,
    };
    corpus.push(base);

    // La categoría del portal es la prueba: no se adivina el sector por palabras.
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
        reasons: [{ term: job.category, family, where: 'titulo', weight: 5 }],
        score: 15,
        plazaNames: [],
      },
      excerpt:
        excerpt(text, 420) ||
        `Puesto remoto de ${family} en ${base.organism}. Ámbito: ${base.place ?? 'no indicado'}.`,
      hasFullText: Boolean(text),
    });
  }

  offers.sort((a, b) => String(b.publishedAt ?? '').localeCompare(String(a.publishedAt ?? '')));
  const kept = offers.slice(0, maxOffers);
  stats.kept = kept.length;
  log(`Remotive: ${stats.items} ofertas, ${kept.length} TIC remotas accesibles desde España`);
  await sleep(0);
  return { offers: kept, corpus, stats };
}
