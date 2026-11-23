/**
 * Ofertas añadidas a mano.
 *
 * No hay portal privado de Tenerife con un listado estable y legible (InfoJobs y
 * LinkedIn no lo permiten), así que la vía honesta para «cualquier empleo» es que
 * el dueño pegue la oferta que ha encontrado. Se guarda en
 * `data/manual/offers.json` y la ingesta la trata como una fuente más.
 *
 * Formato de cada entrada (todas las claves salvo `title` y `url` son opcionales):
 *   {
 *     "title": "Técnico/a de sistemas",
 *     "url": "https://…",
 *     "company": "Nombre de la empresa",
 *     "place": "Santa Cruz de Tenerife",
 *     "mode": "presencial" | "remoto" | "hibrido",
 *     "kind": "privada" | "publica",
 *     "text": "descripción pegada, para clasificar y para el buscador"
 *   }
 *
 * Se edita a mano o con `node scripts/add-offer.mjs --title … --url …`.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { classifyOffer } from './classify.mjs';
import { collapse, normalize } from './text.mjs';
import { detectWorkMode } from './emplea.mjs';

export const MANUAL_SOURCE = {
  id: 'manual',
  label: 'Añadidas a mano',
  longLabel: 'Ofertas añadidas a mano por el dueño',
  url: 'data/manual/offers.json',
  api: 'data/manual/offers.json',
  scope: 'Lo que hayas pegado: cada una declara su lugar',
  what: 'Ofertas privadas o públicas que no publican un listado legible y se añaden pegando el enlace.',
  method: 'Archivo local versionado; sin red y sin sesión',
  caveat:
    'La fecha es la del día en que se añadió, no la de publicación, salvo que la indiques en el texto. La oferta desaparece cuando la borras del archivo: nadie comprueba que siga abierta.',
};

/** Normaliza una entrada escrita a mano. Devuelve null si no se puede usar. */
export function normalizeManualOffer(raw, todayIso) {
  if (!raw || typeof raw !== 'object') return null;
  const title = collapse(String(raw.title ?? '')).trim();
  const url = String(raw.url ?? '').trim();
  if (title.length < 3 || !/^https?:\/\//i.test(url)) return null;
  const text = collapse(String(raw.text ?? '')).replace(/\s+/g, ' ').trim();
  const place = raw.place ? collapse(String(raw.place)) : null;
  const mode = raw.mode ?? detectWorkMode(`${title} ${text}`);
  const kind = raw.kind === 'publica' || raw.kind === 'privada' ? raw.kind : 'privada';
  return {
    title,
    url,
    company: raw.company ? collapse(String(raw.company)) : null,
    place,
    mode,
    kind,
    text,
    addedAt: String(raw.addedAt ?? todayIso).slice(0, 10),
  };
}

export async function readManualOffers(root, todayIso = new Date().toISOString().slice(0, 10)) {
  let payload;
  try {
    payload = JSON.parse(await readFile(join(root, 'data', 'manual', 'offers.json'), 'utf8'));
  } catch {
    return [];
  }
  const list = Array.isArray(payload) ? payload : (payload?.offers ?? []);
  return list.map((raw) => normalizeManualOffer(raw, todayIso)).filter(Boolean);
}

export async function collectManual({ root, log = () => {} }) {
  const stats = { items: 0, itCandidates: 0, errors: [] };
  const offers = [];
  const corpus = [];
  const todayIso = new Date().toISOString().slice(0, 10);
  const entries = await readManualOffers(root, todayIso);
  stats.items = entries.length;

  for (const entry of entries) {
    const guess = classifyOffer(entry.title, entry.text);
    if (!guess.isIT) continue;
    stats.itCandidates += 1;
    const base = {
      source: 'manual',
      officialId: `MAN-${normalize(entry.title).slice(0, 40).replace(/\s+/g, '-')}-${entry.addedAt}`,
      title: entry.title,
      organism: entry.company ?? 'Empresa no indicada',
      scope: entry.mode === 'remoto' ? 'remoto' : 'tenerife',
      place: entry.place,
      publishedAt: null,
      firstSeenAt: entry.addedAt,
      bulletin: 'Añadida a mano',
      section: entry.mode ? `Modalidad: ${entry.mode}` : 'Modalidad sin indicar',
      url: entry.url,
      pdfUrl: null,
      kind: entry.kind,
      workMode: entry.mode,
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
        level: guess.level,
        families: guess.families,
        reasons: guess.reasons.slice(0, 6),
        score: guess.score,
        plazaNames: guess.plazaNames ?? [],
      },
      excerpt: entry.text.slice(0, 420) || `${entry.title} en ${entry.company ?? 'empresa no indicada'}.`,
      hasFullText: Boolean(entry.text),
    });
  }

  log(`A mano: ${stats.items} entradas, ${offers.length} TIC`);
  return { offers, corpus, stats };
}
