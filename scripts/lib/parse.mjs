/**
 * Extracción de los datos que la app puede afirmar con el texto en la mano:
 * número de plazas, forma de acceso, grupo, titulación mencionada y plazo.
 *
 * Todo lo que aquí se deduce de una heurística se devuelve con su base
 * ("texto" si la disposición da la fecha, "estimado" si se calcula). La UI está
 * obligada a mostrar esa diferencia: nunca presenta un cálculo como un dato
 * publicado.
 */
import { addBusinessDays, addDays, isoDate, monthFromName, normalize, parseCount, isoRange } from './text.mjs';
import { holidaysForPublication } from './holidays.mjs';

export function extractPlazas(...texts) {
  for (const text of texts) {
    if (!text) continue;
    const raw = String(text);
    // "de siete plazas", "1 plaza", "dos (2) plazas", "varias plazas"
    const patterns = [
      /(\d+)\s*\(?\s*(?:\d+\s*)?\)?\s*plazas?\b/i,
      /\b(?:de|para|con)\s+([a-záéíóúüñ]+(?:\s+y\s+[a-záéíóúüñ]+)?)\s+plazas?\b/i,
    ];
    for (const re of patterns) {
      const m = raw.match(re);
      if (!m) continue;
      const n = parseCount(m[1]);
      if (n && n > 0 && n < 500) return n;
    }
    if (/\bvarias plazas\b/i.test(raw)) return null;
  }
  return null;
}

// Categorías TIC del personal estatutario. Las convocatorias de sanidad (SCS,
// INGESA…) reúnen decenas de categorías y nombran estas solo en un anexo.
const STATUTORY_IT =
  /T[eé]cnic[oa](?:\/[oa])? (?:(?:Especialista|Auxiliar) (?:de|en) Sistemas y Tecnolog[ií]as? de la Informaci[oó]n|Titulad[oa](?:\/[oa])? (?:Medi[oa]|Superior)(?:\/[oa])? en Inform[aá]tica)/gi;

/**
 * Nombres de plaza tal y como los escribe la convocatoria:
 *   "plazas de Técnico/a de Grado Superior en Informática"
 *   "puestos de trabajo de Analista Programador"
 * Clasificar el nombre de la plaza es mucho más fiable que clasificar el texto
 * entero de la resolución, donde "datos" o "sede electrónica" aparecen siempre.
 */
export function extractPlazaNames(text, limit = 8) {
  const flat = String(text || '').replace(/\s+/g, ' ');
  const patterns = [
    // "plazas de Técnico/a de Sistemas" -> exige mayúscula inicial: es el
    // nombre del puesto, no una frase cualquiera que empieza por "de".
    /\b(?:plazas?|puestos? de trabajo|puesto de trabajo)\s+(?:de|del|de la|de los|de las|en)\s+([A-ZÁÉÍÓÚÑ][^,.;:()\n]{3,90})/g,
    // "categoría de Técnico/a", "cuerpo de Gestión de Sistemas", "escala de Informática"
    /\b(?:categor[ií]a|escala|cuerpo|clase)\s+(?:de|del|de la)\s+([A-ZÁÉÍÓÚÑa-záéíóúñ][^,.;:()\n]{3,90})/g,
  ];
  const out = [];
  const seen = new Set();
  // Van primero para que el límite no las deje fuera.
  for (const [name] of flat.matchAll(STATUTORY_IT)) {
    if (seen.has(normalize(name))) continue;
    seen.add(normalize(name));
    out.push(name);
  }
  const stopStart = /^(otras?|otros?|la|el|los|las|su|sus|todas?|todos?|alguna|alguno|estas?|estos?|diferentes|personal|administraciones?|consejer[ií]a|servicio|centros?|exterior|distinta|misma)\b/i;

  for (const re of patterns) {
    let m;
    while ((m = re.exec(flat)) && out.length < limit * 3) {
      let phrase = m[1]
        .replace(/\s+/g, ' ')
        .replace(
          /\b(convocad[oa]s?|correspondientes?|mediante|seg[uú]n|adscrit[oa]s?|vacantes?|pertenecientes?|para cuyo|que se|de la misma|en el cuerpo|del cuerpo)\b[\s\S]*$/i,
          '',
        )
        .trim()
        .replace(/[,;:.\s]+$/, '');
      if (phrase.length < 4 || stopStart.test(phrase)) continue;
      const key = normalize(phrase);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(phrase);
    }
  }
  return out.slice(0, limit);
}

export function extractAccess(...texts) {
  const joined = texts.filter(Boolean).join(' ');
  if (/promoci[oó]n interna/i.test(joined)) return 'promocion-interna';
  if (/concurso\s*[-–]?\s*oposici[oó]n/i.test(joined)) return 'concurso-oposicion';
  if (/concurso de m[eé]ritos/i.test(joined)) return 'concurso';
  if (/libre designaci[oó]n/i.test(joined)) return 'libre-designacion';
  if (/turno libre|acceso libre/i.test(joined)) return 'libre';
  if (/oposici[oó]n/i.test(joined)) return 'oposicion';
  if (/concurso/i.test(joined)) return 'concurso';
  return null;
}

export function extractGrupo(...texts) {
  for (const text of texts) {
    if (!text) continue;
    const m = String(text).match(/\bgrupo\s*([abc][12]?|e)\b/i);
    if (m) return m[1].toUpperCase();
  }
  return null;
}

const TITULACION_PATTERNS = [
  [/grado en ingenier[ií]a inform[aá]tica/i, 'Grado en Ingeniería Informática'],
  [/grado en ingenier[ií]a (?:de|en) (?:software|computadores|sistemas de informaci[oó]n|tecnolog[ií]as de la informaci[oó]n)/i, 'Grado en Ingeniería (rama informática)'],
  [/ingenier[ií]a (?:t[eé]cnica|superior) en inform[aá]tica/i, 'Ingeniería en Informática'],
  [/grado en (?:ciencia|ciencias) de datos/i, 'Grado en Ciencia de Datos'],
  [/grado en ingenier[ií]a de telecomunicaci[oó]n/i, 'Grado en Ingeniería de Telecomunicación'],
  [/t[eé]cnico(?:a)? superior en (?:administraci[oó]n de sistemas inform[aá]ticos en red|asir)/i, 'TS Administración de Sistemas Informáticos en Red'],
  [/t[eé]cnico(?:a)? superior en (?:desarrollo de aplicaciones (?:web|multiplataforma)|daw|dam)/i, 'TS Desarrollo de Aplicaciones'],
  [/t[eé]cnico(?:a)? superior en (?:sistemas (?:microinform[aá]ticos|inform[aá]ticos) y redes|smr)/i, 'TS Sistemas Microinformáticos y Redes'],
  [/(?:ciclo|t[eé]cnico(?:a)?) (?:formativo )?de grado superior/i, 'Ciclo Formativo de Grado Superior'],
  [/grado en ingenier[ií]a/i, 'Grado en Ingeniería'],
  [/\blingenier[ií]a (?:t[eé]cnica|superior)\b/i, 'Ingeniería técnica/superior'],
  [/\blicenciatura\b|\bgrado\b/i, 'Titulación universitaria de grado'],
  [/\bdiplomatura\b/i, 'Diplomatura universitaria'],
  [/\bbachillerato\b/i, 'Bachillerato'],
  [/\bgraduado en educaci[oó]n secundaria\b|\bESO\b/, 'ESO'],
];

export function extractTitulacion(...texts) {
  const joined = texts.filter(Boolean).join(' \n ');
  if (!joined) return [];
  const found = [];
  for (const [re, label] of TITULACION_PATTERNS) {
    if (re.test(joined) && !found.includes(label)) found.push(label);
  }
  return found.slice(0, 4);
}

/**
 * Plazo de presentación de solicitudes.
 *
 * 1. Si el texto da una fecha final explícita ("hasta el 5 de diciembre de
 *    2026"), esa manda: base "texto".
 * 2. Si da un número de días desde la publicación ("veinte días hábiles"),
 *    se calcula y se marca base "estimado" (la app avisa de que no descuenta
 *    festivos).
 *
 * @param {string} text
 * @param {string|null} publishedAt ISO YYYY-MM-DD
 * @returns {{date: string|null, basis: 'texto'|'calculado'|'estimado'|'desconocido', quote: string|null, days: number|null}}
 */
export function extractDeadline(text, publishedAt) {
  const flat = String(text || '').replace(/\s+/g, ' ').trim();
  if (!flat) return { date: null, basis: 'desconocido', quote: null, days: null };

  const anchor = findDeadlineAnchor(flat);

  // Fecha final explícita.
  const explicit = flat.match(
    /(?:hasta\s+(?:el\s+)?|finaliza(?:r[aá])?\s+el\s+|plazo\s+(?:de\s+presentaci[oó]n\s+)?(?:finaliza|termina)\s+(?:el\s+)?)(\d{1,2})\s+de\s+([a-záéíóú]+)(?:\s+de\s+(\d{4}))?/i,
  );
  if (explicit) {
    const day = Number(explicit[1]);
    const month = monthFromName(explicit[2]);
    const publishedYear = publishedAt ? Number(publishedAt.slice(0, 4)) : new Date().getUTCFullYear();
    const year = explicit[3] ? Number(explicit[3]) : publishedYear;
    let date = isoDate(year, month, day);
    if (!date && month) date = isoDate(year + 1, month, day);
    // Una fecha muy anterior a la publicación (o a más de seis meses) no es el
    // plazo de esta convocatoria: el texto está citando otra resolución.
    if (date && withinSaneWindow(date, publishedAt)) {
      return { date, basis: 'texto', quote: sentenceAround(flat, explicit.index ?? 0), days: null };
    }
  }

  if (!anchor) return { date: null, basis: 'desconocido', quote: null, days: null };
  if (!publishedAt) {
    return { date: null, basis: 'desconocido', quote: sentenceAround(flat, anchor.index), days: anchor.days };
  }

  const start = anchor.fromPublication ? addDays(publishedAt, 1) : publishedAt;
  const holidays = anchor.business ? holidaysForPublication(start) : null;
  const date = anchor.business ? addBusinessDays(start, anchor.days, holidays) : addDays(start, anchor.days);
  if (!withinSaneWindow(date, publishedAt)) {
    return { date: null, basis: 'desconocido', quote: sentenceAround(flat, anchor.index), days: anchor.days };
  }
  return {
    date,
    basis: anchor.business ? (holidays ? 'calculado' : 'estimado') : 'estimado',
    quote: sentenceAround(flat, anchor.index),
    days: anchor.days,
  };
}

/** El plazo de una convocatoria cae entre la publicación y seis meses después. */
function withinSaneWindow(date, publishedAt) {
  if (!date) return false;
  if (!publishedAt) return true;
  const diff = (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${publishedAt}T00:00:00Z`)) / 86400000;
  return diff >= 0 && diff <= 180;
}

function findDeadlineAnchor(flat) {
  const numberWord = 'un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|diecis[eé]is|diecisiete|dieciocho|diecinueve|veinte|veintiuno|veintiún|veintid[oó]s|veintitr[eé]s|veinticuatro|veinticinco|veintis[eé]is|veintisiete|veintiocho|veintinueve|treinta';
  const re = new RegExp(
    `plazo[^.]{0,140}?(?:de\\s+)?(${numberWord}|\\d{1,2})\\s+(d[ií]as?)\\s+(h[aá]biles|naturales)`,
    'i',
  );
  let m = re.exec(flat);
  if (!m) {
    // "el plazo de presentación será de veinte días hábiles"
    const re2 = new RegExp(`(${numberWord}|\\d{1,2})\\s+(d[ií]as?)\\s+(h[aá]biles|naturales)[^.]{0,80}?(?:solicitud|instancia|inscripci[oó]n)`, 'i');
    m = re2.exec(flat);
  }
  if (!m) return null;
  const days = parseCount(m[1]);
  if (!days) return null;
  const window = flat.slice(Math.max(0, (m.index ?? 0) - 220), (m.index ?? 0) + m[0].length + 220);
  const fromPublication = /(?:d[ií]a siguiente|siguiente al de (?:la )?publicaci[oó]n|a partir del d[ií]a siguiente)/i.test(window);
  return {
    days,
    business: /h[aá]biles/i.test(m[3]),
    fromPublication,
    index: m.index ?? 0,
  };
}

function sentenceAround(flat, index) {
  const start = Math.max(0, flat.lastIndexOf('. ', index) + 1, flat.lastIndexOf('; ', index) + 1);
  const endCandidates = [flat.indexOf('. ', index), flat.indexOf('; ', index)].filter((i) => i > index);
  const end = endCandidates.length ? Math.min(...endCandidates) + 1 : Math.min(flat.length, index + 320);
  return flat.slice(start, Math.min(end, start + 420)).trim();
}

/** Últimos N días ISO, incluido hoy (para ventanas de ingesta). */
export function windowDates(days, today = new Date()) {
  return isoRange(days, today);
}

export { normalize };
