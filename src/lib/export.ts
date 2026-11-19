import type { Offer } from './types';

/** Campos que se exportan; el orden es el de la cabecera del CSV. */
const COLUMNS = [
  ['fuente', (o: Offer) => o.source.toUpperCase()],
  ['identificador', (o: Offer) => o.officialId],
  ['titulo', (o: Offer) => o.title],
  ['organismo', (o: Offer) => o.organism],
  ['ambito', (o: Offer) => o.place ?? ''],
  ['publicado', (o: Offer) => o.publishedAt ?? o.firstSeenAt ?? ''],
  ['boletin', (o: Offer) => o.bulletin],
  ['plazas', (o: Offer) => (o.plazas == null ? '' : String(o.plazas))],
  ['acceso', (o: Offer) => o.access ?? ''],
  ['grupo', (o: Offer) => o.grupo ?? ''],
  ['titulacion', (o: Offer) => o.titulacion.join(' | ')],
  ['plazo', (o: Offer) => o.deadline ?? ''],
  ['base_plazo', (o: Offer) => o.deadlineBasis],
  ['familias', (o: Offer) => o.it.families.join(' | ')],
  ['nivel', (o: Offer) => o.it.level],
  ['pruebas', (o: Offer) => o.it.reasons.map((r) => `${r.term} (${r.where})`).join(' | ')],
  ['url', (o: Offer) => o.url],
] as const;

/**
 * CSV con `;` (lo que espera Excel en configuración española), comillas
 * dobladas dentro de los campos y BOM para que Excel no rompa los acentos.
 */
export function toCsv(offers: Offer[]): string {
  const escape = (value: string) => {
    const text = String(value ?? '');
    return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [COLUMNS.map(([name]) => name).join(';')];
  for (const offer of offers) {
    lines.push(COLUMNS.map(([, get]) => escape(get(offer))).join(';'));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function toJson(offers: Offer[], generatedAt: string): string {
  return JSON.stringify(
    {
      generatedAt,
      count: offers.length,
      offers: offers.map((offer) => ({
        id: offer.id,
        fuente: offer.source,
        identificador: offer.officialId,
        titulo: offer.title,
        organismo: offer.organism,
        ambito: offer.place,
        publicado: offer.publishedAt,
        boletin: offer.bulletin,
        plazas: offer.plazas,
        acceso: offer.access,
        grupo: offer.grupo,
        titulacion: offer.titulacion,
        plazo: offer.deadline,
        basePlazo: offer.deadlineBasis,
        plazoCita: offer.deadlineQuote,
        familias: offer.it.families,
        nivel: offer.it.level,
        pruebas: offer.it.reasons,
        url: offer.url,
        pdf: offer.pdfUrl,
      })),
    },
    null,
    2,
  );
}

function icsEscape(text: string): string {
  return String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function icsDate(iso: string): string {
  return iso.slice(0, 10).replace(/-/g, '');
}

function addOneDay(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Aplana líneas a 75 bytes como pide RFC 5545. */
function fold(line: string): string {
  if (line.length <= 74) return line;
  const parts: string[] = [];
  let rest = line;
  parts.push(rest.slice(0, 74));
  rest = rest.slice(74);
  while (rest.length > 73) {
    parts.push(` ${rest.slice(0, 73)}`);
    rest = rest.slice(73);
  }
  if (rest) parts.push(` ${rest}`);
  return parts.join('\r\n');
}

/**
 * Calendario con el día de cierre de cada convocatoria. Son eventos de día
 * completo: el plazo termina ese día, no a una hora concreta.
 */
export function toIcs(offers: Offer[], now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const events = offers
    .filter((offer) => Boolean(offer.deadline))
    .map((offer) => {
      const summary = `Cierra plazo: ${offer.title.slice(0, 90)}`;
      const description = [
        `${offer.organism}`,
        offer.bulletin,
        `Identificador: ${offer.officialId}`,
        `Plazo: ${offer.deadlineBasis === 'texto' ? 'fecha publicada' : 'calculado en días hábiles'}`,
        offer.url,
      ].join('\n');
      return [
        'BEGIN:VEVENT',
        `UID:${offer.id.replace(/[^\w.:-]/g, '-')}@empleo-it-canarias`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${icsDate(offer.deadline as string)}`,
        `DTEND;VALUE=DATE:${icsDate(addOneDay(offer.deadline as string))}`,
        fold(`SUMMARY:${icsEscape(summary)}`),
        fold(`DESCRIPTION:${icsEscape(description)}`),
        fold(`URL:${icsEscape(offer.url)}`),
        'TRANSP:TRANSPARENT',
        'END:VEVENT',
      ].join('\r\n');
    });

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//empleo-it-canarias//Convocatorias TIC//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    fold('X-WR-CALNAME:Plazos de convocatorias TIC (Canarias)'),
    ...events,
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Revocar en el siguiente turno: Safari cancela la descarga si se revoca ya.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportFilename(extension: string, today = new Date()): string {
  return `convocatorias-tic-canarias-${today.toISOString().slice(0, 10)}.${extension}`;
}
