import type { CorpusItem, Offer } from './types';

/** Palabras sin valor para comparar títulos oficiales entre sí. */
const STOPWORDS = new Set(
  `de del la las el los y e o u a al en por para con sin sobre entre desde hasta como que se su sus un una uno unos unas
   este esta estos estas ese esa esos esas al lo le les es son sera ser sido fue han ha
   resolucion orden anuncio acuerdo decreto ley real disposicion correccion errores
   publica publicado publicacion convoca convocatoria convocan proceso selectivo pruebas
   plazas plaza puesto puestos trabajo provision proveer ingreso turno libre sistema general acceso
   mediante relativo referente aprobacion aprobar bases reguladoras convocadas correspondientes
   de la del los las`
    .split(/\s+/)
    .filter(Boolean),
);

const OFFICIAL_DOMAINS = [
  'boe.es',
  'gobiernodecanarias.org',
  'tenerife.es',
  'gobcan.es',
  'administracion.gob.es',
  'sede.gobiernodecanarias.org',
];

const FREE_EMAIL_DOMAINS = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.es', 'yahoo.com', 'hotmail.es', 'live.com'];

const SOURCE_NAMES: Record<string, string> = {
  boe: 'el BOE',
  boc: 'el BOC',
  cabildo: 'el Cabildo',
};

function isInternalTfeId(id: string): boolean {
  return /^TFE-/i.test(id);
}

export interface Match {
  item: CorpusItem;
  score: number;
  shared: string[];
  isOffer: boolean;
}

export type Severity = 'info' | 'warn' | 'danger';

export interface Signal {
  id: string;
  severity: Severity;
  label: string;
  detail: string;
}

export type Verdict = 'identificador' | 'coincidencia-fuerte' | 'coincidencia-parcial' | 'sin-constancia' | 'vacio';

export interface VerifyResult {
  verdict: Verdict;
  ids: string[];
  matches: Match[];
  signals: Signal[];
  headline: string;
  explanation: string;
}

export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(input: string): string[] {
  return normalizeText(input)
    .split(' ')
    .filter((token) => token.length >= 3 && !STOPWORDS.has(token) && !/^\d+$/.test(token));
}

/** Identificadores oficiales citados en el texto pegado. */
export function extractOfficialIds(input: string): string[] {
  const ids = new Set<string>();
  for (const match of input.matchAll(/BOE-[A-Z]-\d{4}-\d+/gi)) ids.add(match[0].toUpperCase());
  for (const match of input.matchAll(/BOC-[A-Z]-\d{4}-\d{3}-\d+/gi)) ids.add(match[0].toUpperCase());
  for (const match of input.matchAll(/TFE-(\d{5,})/gi)) ids.add(`TFE-${match[1]}`);
  for (const match of input.matchAll(/tramites\/(\d{5,})/gi)) ids.add(`TFE-${match[1]}`);
  return [...ids];
}

export function extractDomain(input: string): string | null {
  const match = input.match(/https?:\/\/([^/\s?#]+)/i);
  return match ? match[1].toLowerCase().replace(/^www\./, '') : null;
}

export function isOfficialDomain(domain: string | null): boolean {
  if (!domain) return false;
  return OFFICIAL_DOMAINS.some((official) => domain === official || domain.endsWith(`.${official}`) || domain.endsWith(official));
}

/** Señales de riesgo: describen lo que falta, no acusan a nadie de fraude. */
export function analyzeSignals(input: string, ids: string[], domain: string | null): Signal[] {
  const signals: Signal[] = [];
  const text = input;
  const lower = text.toLowerCase();
  const official = ids.filter((id) => !isInternalTfeId(id));
  const tfe = ids.filter(isInternalTfeId);

  if (official.length) {
    signals.push({
      id: 'id-oficial',
      severity: 'info',
      label: 'Cita un identificador oficial',
      detail: `${official.join(', ')}. Se puede comprobar directamente en el boletín.`,
    });
  } else if (tfe.length) {
    signals.push({
      id: 'tramite-sede',
      severity: 'info',
      label: 'Enlace a un trámite de la sede',
      detail: `El enlace apunta a un trámite concreto (${tfe.join(', ')}) del portal de convocatorias. Comprueba que el trámite siga abierto.`,
    });
  } else {
    signals.push({
      id: 'sin-id',
      severity: 'warn',
      label: 'Sin identificador oficial',
      detail:
        'Una convocatoria publicada en el BOE o en el BOC tiene un identificador (BOE-A-…, BOC-A-…). Si el anuncio no lo cita, compruébalo en el boletín antes de presentar nada.',
    });
  }

  if (isOfficialDomain(domain)) {
    signals.push({
      id: 'dominio-oficial',
      severity: 'info',
      label: 'Enlace a un dominio oficial',
      detail: `${domain} pertenece a una administración pública.`,
    });
  } else if (domain) {
    signals.push({
      id: 'dominio-tercero',
      severity: 'warn',
      label: 'Enlace fuera de los dominios oficiales',
      detail: `${domain} no es un dominio de una administración pública. Puede ser un portal de empleo legítimo, pero la convocatoria debe existir también en la fuente oficial.`,
    });
  }

  const email = text.match(/[\w.+-]+@([\w-]+\.)+[a-z]{2,}/i);
  const emailDomain = email ? email[0].split('@')[1]?.toLowerCase() : null;
  if (emailDomain && FREE_EMAIL_DOMAINS.includes(emailDomain)) {
    signals.push({
      id: 'email-personal',
      severity: 'danger',
      label: 'Contacto en correo personal',
      detail: `El anuncio usa ${email?.[0]}, un correo gratuito. Las administraciones publican con direcciones institucionales (@gobiernodecanarias.org, @boe.es, @tenerife.es…).`,
    });
  }

  if (/(bizum|transferencia|ingreso en cuenta|tarjeta de credito|abonar|pago de (?:la )?(?:tasa|inscripcion|matricula|gestion)|pagar (?:para|la))/i.test(lower)) {
    signals.push({
      id: 'pago',
      severity: 'danger',
      label: 'Pide un pago para participar',
      detail:
        'Las tasas oficiales se pagan en la sede electrónica del organismo, con un modelo y un justificante. Un pago por transferencia, Bizum o tarjeta a un particular no es un procedimiento administrativo.',
    });
  }

  if (/(whatsapp|telegram)/i.test(lower)) {
    signals.push({
      id: 'mensajeria',
      severity: 'warn',
      label: 'Contacto por mensajería',
      detail: 'Las convocatorias se tramitan por sede electrónica; WhatsApp o Telegram no son canales oficiales.',
    });
  }

  if (/(urgente|ultimas horas|solo hoy|plazo hoy|inscripcion inmediata|plazas limitadas)/i.test(normalizeText(lower))) {
    signals.push({
      id: 'urgencia',
      severity: 'warn',
      label: 'Lenguaje de urgencia',
      detail: 'La presión de tiempo es habitual en anuncios que no quieren que compruebes la fuente oficial.',
    });
  }

  if (/(bit\.ly|tinyurl|t\.co|goo\.gl|cutt\.ly)/i.test(lower)) {
    signals.push({
      id: 'enlace-acortado',
      severity: 'warn',
      label: 'Enlace acortado',
      detail: 'No se puede ver a qué dominio lleva sin abrirlo. Pide el enlace completo.',
    });
  }

  if (!/(ayuntamiento|cabildo|gobierno de canarias|consejeria|ministerio|universidad|servicio canario|administracion|organismo|sede electronica|boe|boc)/i.test(normalizeText(lower))) {
    signals.push({
      id: 'sin-organismo',
      severity: 'warn',
      label: 'No identifica al organismo convocante',
      detail: 'Una convocatoria oficial siempre dice qué administración convoca, con qué boletín y con qué plazo.',
    });
  }

  return signals;
}

interface Index {
  df: Map<string, number>;
  tokensByItem: Map<string, Set<string>>;
  total: number;
}

export function buildIndex(items: CorpusItem[]): Index {
  const df = new Map<string, number>();
  const tokensByItem = new Map<string, Set<string>>();
  for (const item of items) {
    const tokens = new Set(tokenize(`${item.title} ${item.organism}`));
    tokensByItem.set(item.id, tokens);
    for (const token of tokens) df.set(token, (df.get(token) ?? 0) + 1);
  }
  return { df, tokensByItem, total: items.length };
}

/**
 * Compara el texto pegado con los títulos publicados. La puntuación es la
 * proporción de "peso" de las palabras del anuncio que aparecen en el título
 * oficial, ponderando más las palabras raras (informática pesa mucho,
 * convocatoria pesa cero porque se ha eliminado).
 */
export function scoreMatches(input: string, items: CorpusItem[], index: Index, offerIds: Set<string>): Match[] {
  const query = [...new Set(tokenize(input))];
  if (!query.length || !items.length) return [];
  const weight = (token: string) => Math.log((index.total + 1) / ((index.df.get(token) ?? 0) + 1)) + 0.15;
  const totalWeight = query.reduce((sum, token) => sum + weight(token), 0);
  if (totalWeight <= 0) return [];

  const scored: Match[] = [];
  for (const item of items) {
    const tokens = index.tokensByItem.get(item.id);
    if (!tokens) continue;
    const shared: string[] = [];
    let earned = 0;
    for (const token of query) {
      if (tokens.has(token)) {
        shared.push(token);
        earned += weight(token);
      }
    }
    if (shared.length < 2) continue;
    const score = earned / totalWeight;
    if (score < 0.32) continue;
    scored.push({ item, score, shared, isOffer: offerIds.has(item.id) });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, 4);
}

export function verifyOfferText(input: string, corpus: CorpusItem[], offers: Offer[]): VerifyResult {
  const ids = extractOfficialIds(input);
  const domain = extractDomain(input);
  const signals = analyzeSignals(input, ids, domain);

  if (!input.trim()) {
    return {
      verdict: 'vacio',
      ids: [],
      matches: [],
      signals: [],
      headline: 'Pega el anuncio que quieres comprobar',
      explanation: 'Un texto, un enlace o el identificador del boletín. La comprobación se hace contra las convocatorias indexadas.',
    };
  }

  const byId = new Map(corpus.map((item) => [item.officialId.toUpperCase(), item]));
  const exact = ids.map((id) => byId.get(id.toUpperCase())).filter((item): item is CorpusItem => Boolean(item));
  const offerIds = new Set(offers.map((offer) => offer.id));

  if (exact.length) {
    const matches = exact.map((item) => ({
      item,
      score: 1,
      shared: [],
      isOffer: offerIds.has(item.id),
    }));
    const itOffer = matches.find((m) => m.isOffer);
    const item = matches[0].item;
    const isTfe = isInternalTfeId(item.officialId);
    return {
      verdict: 'identificador',
      ids,
      matches,
      signals,
      headline: `Consta en ${SOURCE_NAMES[item.source] ?? item.source}`,
      explanation: isTfe
        ? 'El enlace corresponde a un trámite de convocatoria del Cabildo que la app tiene indexado. Abre el trámite en la sede para leer el plazo: el portal no lo publica.'
        : itOffer
          ? 'El identificador existe y corresponde a una convocatoria TIC de este listado. Abre el documento oficial para leer las bases y el plazo.'
          : 'El identificador existe en el boletín indexado. Si no aparece en el listado TIC es porque su clasificación no la considera del sector: revisa el documento oficial.',
    };
  }

  const index = buildIndex(corpus);
  const matches = scoreMatches(input, corpus, index, offerIds);
  const best = matches[0];

  if (!best) {
    return {
      verdict: 'sin-constancia',
      ids,
      matches,
      signals,
      headline: 'No consta en las fuentes indexadas',
      explanation:
        'No se ha encontrado un título equivalente entre las convocatorias descargadas. Eso no significa que sea falsa: puede ser anterior a la ventana indexada, de otra administración o de empleo privado. Comprueba el enlace oficial y el boletín del organismo.',
    };
  }

  const strong = best.score >= 0.62;
  return {
    verdict: strong ? 'coincidencia-fuerte' : 'coincidencia-parcial',
    ids,
    matches,
    signals,
    headline: strong ? 'Coincide con una publicación oficial' : 'Coincidencia parcial: verifica el documento',
    explanation: strong
      ? `El anuncio pegado se parece a este título publicado en ${SOURCE_NAMES[best.item.source] ?? best.item.source} el ${best.item.publishedAt ?? 'una fecha no disponible'}. Ábrelo y compara el plazo y los requisitos antes de fiarte del texto que te han enviado.`
      : 'Hay parecido, pero no suficiente para darlo por verificado. Puede ser otra convocatoria del mismo organismo o la misma con el título recortado. Abre las coincidencias y compáralas.',
  };
}
