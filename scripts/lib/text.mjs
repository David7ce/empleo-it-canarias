/**
 * Utilidades de texto compartidas por los adaptadores de ingesta.
 * Sin dependencias: solo lo necesario para normalizar HTML y español.
 */

const ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ordm: 'º',
  ordf: 'ª',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  laquo: '«',
  raquo: '»',
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  ntilde: 'ñ',
  Ntilde: 'Ñ',
  uuml: 'ü',
  Uuml: 'Ü',
  ccedil: 'ç',
  Ccedil: 'Ç',
  iexcl: '¡',
  iquest: '¿',
};

export function decodeEntities(input) {
  return String(input).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);/g, (match, body) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return Object.prototype.hasOwnProperty.call(ENTITIES, body) ? ENTITIES[body] : match;
  });
}

/** HTML -> texto plano legible, conservando saltos de línea entre bloques. */
export function htmlToText(html) {
  return decodeEntities(
    String(html)
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|tr|section|article|header|footer)>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\r/g, '')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\n[ ]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Minúsculas sin acentos y sin signos raros: la forma en la que se compara todo. */
export function normalize(input) {
  return decodeEntities(String(input))
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[“”„«»"'`´]/g, ' ')
    .replace(/[^a-z0-9ñç]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function collapse(input) {
  return String(input).replace(/\s+/g, ' ').trim();
}

/** Corta un texto largo por frases completas, sin partir palabras. */
export function excerpt(text, max = 420) {
  const clean = collapse(text);
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('; '));
  return (lastStop > max * 0.5 ? cut.slice(0, lastStop + 1) : cut).trim() + '…';
}

const MESES = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
};

export function monthFromName(name) {
  return MESES[normalize(name)] ?? null;
}

const NUM_WORDS = {
  un: 1,
  una: 1,
  uno: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veintiuno: 21,
  veintiun: 21,
  veintidos: 22,
  veintitres: 23,
  veinticuatro: 24,
  veinticinco: 25,
  veintiseis: 26,
  veintisiete: 27,
  veintiocho: 28,
  veintinueve: 29,
  treinta: 30,
  cuarenta: 40,
  cuarenta_y_cinco: 45,
  cincuenta: 50,
  sesenta: 60,
  noventa: 90,
};

/** "veinte" -> 20, "20" -> 20, "veintitrés" -> 23. */
export function parseCount(raw) {
  const norm = normalize(raw).replace(/\s+/g, '_');
  if (/^\d+$/.test(norm)) return Number(norm);
  if (NUM_WORDS[norm] != null) return NUM_WORDS[norm];
  const compact = norm.replace(/_/g, '');
  if (NUM_WORDS[compact] != null) return NUM_WORDS[compact];
  // "treinta y dos"
  const m = norm.match(/^([a-z]+)_y_([a-z]+)$/);
  if (m && NUM_WORDS[m[1]] && NUM_WORDS[m[2]]) return NUM_WORDS[m[1]] + NUM_WORDS[m[2]];
  return null;
}

/** Fecha ISO (YYYY-MM-DD) a partir de año, mes y día, validando el resultado. */
export function isoDate(year, month, day) {
  if (!year || !month || !day) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return d.toISOString().slice(0, 10);
}

export function addDays(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Suma días hábiles. Sin `holidays` solo descuenta sábados y domingos; con un
 * conjunto de festivos (ver holidays.mjs) descuenta también esos días.
 */
export function addBusinessDays(iso, days, holidays = null) {
  const d = new Date(`${iso}T00:00:00Z`);
  let left = days;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const wd = d.getUTCDay();
    if (wd === 0 || wd === 6) continue;
    const key = d.toISOString().slice(0, 10);
    if (holidays && holidays.has(key)) continue;
    left -= 1;
  }
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromIso, toIso) {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86400000);
}

/** Rango de fechas ISO, del más antiguo al más reciente. */
export function isoRange(days, today = new Date()) {
  const out = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    d.setUTCDate(d.getUTCDate() - i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}
