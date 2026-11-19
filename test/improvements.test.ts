import { describe, expect, it } from 'vitest';
import { holidaySet, holidaySetForRange } from '../scripts/lib/holidays.mjs';
import { addBusinessDays } from '../scripts/lib/text.mjs';
import { parseBopSummary } from '../scripts/lib/bop.mjs';
import { toCsv, toIcs, toJson } from '../src/lib/export';
import { decodeCorpus } from '../src/lib/corpus';
import type { Offer } from '../src/lib/types';

const canon2026 = holidaySet(2026);
const canon2027 = holidaySet(2027);

describe('festivos de Canarias', () => {
  it('incluye el traslado de Todos los Santos y no inventa el 6 de diciembre de 2026', () => {
    expect(canon2026?.has('2026-11-02')).toBe(true);
    expect(canon2026?.has('2026-12-07')).toBe(false);
    expect(canon2026?.has('2026-12-06')).toBe(false);
    expect(canon2026?.has('2026-02-02')).toBe(true); // Candelaria, Tenerife
  });

  it('conoce 2027 y avisa cuando un año no está verificado', () => {
    expect(canon2027?.has('2027-08-16')).toBe(true);
    expect(holidaySet(2025)).toBeNull();
    expect(holidaySetForRange('2026-12-01', '2027-01-15')).toBeInstanceOf(Set);
    expect(holidaySetForRange('2024-12-01', '2025-01-15')).toBeNull();
  });

  it('descuenta el festivo al sumar días hábiles', () => {
    // Jueves 29 oct 2026 + 2 hábiles: 30 (viernes), el 2 de noviembre es
    // festivo, así que cae el martes 3.
    expect(addBusinessDays('2026-10-29', 2, canon2026)).toBe('2026-11-03');
    // Sin festivos solo se saltan sábado y domingo.
    expect(addBusinessDays('2026-10-29', 2)).toBe('2026-11-02');
  });
});

const bopFixture = `<!DOCTYPE html><HTML><HEAD><meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1"></HEAD><BODY>
<TABLE><TR><TD><b>BOLETIN OFICIAL DE SANTA CRUZ DE TENERIFE</b></TD></TR>
<TR><TD>SUMARIO DEL BOLET&Iacute;N N&ordm; 140 , DE FECHA 18-11-26</TD></TR>
<TR><TD><a href="../boletines/2026/18-11-26/18-11-26.pdf">Descargar Bolet&iacute;n</a></TD></TR>
<TR><TD><span class="f"><font color="navy"><b> II. ADMINISTRACION DE LA COMUNIDAD AUTONOMA </b></font></span></TD></TR>
<TR><TD><b><i>CONSEJERÍA DE TURISMO Y EMPLEO</i></b></TD></TR>
<TR><TD>- Convenio Colectivo Provincial del Sector del Comercio de la alimentación</TD></TR>
<TR><TD><span class="f"><font color="navy"><b> III. ADMINISTRACION LOCAL </b></font></span></TD></TR>
<TR><TD><b><i>CABILDO INSULAR DE TENERIFE</i></b></TD></TR>
<TR><TD>- Anuncio relativo a la convocatoria pública para la cobertura de una plaza de Técnico/a de Sistemas de Información</TD></TR>
<TR><TD><b><i>AYUNTAMIENTO DE SANTA CRUZ DE TENERIFE</i></b></TD></TR>
<TR><TD>- Anuncio relativo a la aprobación de las bases y convocatoria para la cobertura de dos plazas de Técnico/a de Administración General</TD></TR>
</TABLE></BODY></HTML>`;

describe('BOP de Santa Cruz de Tenerife', () => {
  it('lee número, fecha, PDF y anuncios con su organismo y sección', () => {
    const bulletin = parseBopSummary(bopFixture);
    expect(bulletin.number).toBe('140');
    expect(bulletin.date).toBe('2026-11-18');
    expect(bulletin.pdf).toBe('https://bopsantacruzdetenerife.es/boletines/2026/18-11-26/18-11-26.pdf');
    expect(bulletin.items).toHaveLength(3);

    const it = bulletin.items[1];
    expect(it.organism).toBe('CABILDO INSULAR DE TENERIFE');
    expect(it.section).toBe('III. ADMINISTRACION LOCAL');
    expect(it.title).toContain('Técnico/a de Sistemas de Información');
  });

  it('no confunde un encabezado de sección con un anuncio', () => {
    const bulletin = parseBopSummary(bopFixture);
    expect(bulletin.items.some((item) => /ADMINISTRACION LOCAL/.test(item.title))).toBe(false);
  });
});

function offer(overrides: Partial<Offer> = {}): Offer {
  return {
    id: 'boc:BOC-A-2026-233-4030',
    source: 'boc',
    officialId: 'BOC-A-2026-233-4030',
    title: 'Convocatoria de Técnico/a de Sistemas de Información; turno libre',
    organism: 'Dirección General de la Función Pública',
    scope: 'canarias',
    place: 'Canarias',
    publishedAt: '2026-11-19',
    bulletin: 'BOC núm. 233 · 19/11/2026',
    section: 'II. Autoridades y personal · Oposiciones y concursos',
    url: 'https://www.gobiernodecanarias.org/boc/2026/233/4030.html',
    pdfUrl: null,
    plazas: 40,
    access: 'libre',
    grupo: 'A1',
    titulacion: ['Grado en Ingeniería Informática'],
    deadline: '2026-12-18',
    deadlineBasis: 'calculado',
    deadlineQuote: 'veinte días hábiles',
    deadlineDays: 20,
    deadlineStatus: 'abierta',
    it: { level: 'probable', families: ['sistemas'], reasons: [{ term: 'sistemas de informacion', family: 'sistemas', where: 'titulo', weight: 4 }], score: 12, plazaNames: [] },
    excerpt: '',
    hasFullText: true,
    ...overrides,
  };
}

describe('exportación', () => {
  it('decodifica el corpus compacto y el formato antiguo', () => {
    const compact = decodeCorpus({
      generatedAt: '',
      window: { days: 1, from: '', to: '' },
      count: 1,
      fields: ['id', 'source', 'officialId', 'title', 'organism', 'publishedAt', 'firstSeenAt', 'url'],
      items: [['boe:BOE-A-1', 'boe', 'BOE-A-1', 'Título', 'Organismo', '2026-11-19', null, 'https://example.test']],
    });
    expect(compact[0]).toMatchObject({ id: 'boe:BOE-A-1', source: 'boe', title: 'Título', firstSeenAt: null });

    const legacy = decodeCorpus({
      generatedAt: '',
      window: { days: 1, from: '', to: '' },
      count: 1,
      items: [{ id: 'x' } as never],
    });
    expect(legacy[0].id).toBe('x');
  });

  it('genera CSV con ; y escapa comillas y punto y coma', () => {
    const csv = toCsv([offer({ title: 'Plaza "especial"; turno libre' })]);
    const [header, row] = csv.split('\r\n');
    expect(header).toContain('identificador;titulo;organismo');
    expect(row).toContain('"Plaza ""especial""; turno libre"');
    expect(row).toContain('BOC-A-2026-233-4030');
    expect(csv.startsWith('\uFEFF')).toBe(true);
  });

  it('genera JSON legible con los campos útiles', () => {
    const json = JSON.parse(toJson([offer()], '2026-11-19T00:00:00.000Z'));
    expect(json.count).toBe(1);
    expect(json.offers[0]).toMatchObject({ identificador: 'BOC-A-2026-233-4030', nivel: 'probable', plazas: 40 });
  });

  it('genera un calendario con un evento de día completo por plazo', () => {
    const ics = toIcs([offer()], new Date('2026-11-19T10:00:00Z'));
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('UID:boc:BOC-A-2026-233-4030@empleo-it-canarias');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261218');
    expect(ics).toContain('DTEND;VALUE=DATE:20261219');
    expect(ics).toContain('SUMMARY:Cierra plazo:');
    expect(ics.split('BEGIN:VEVENT')).toHaveLength(2);
  });

  it('no incluye convocatorias sin plazo en el calendario', () => {
    const ics = toIcs([offer({ deadline: null })]);
    expect(ics).not.toContain('BEGIN:VEVENT');
    expect(ics).toContain('END:VCALENDAR');
  });
});

