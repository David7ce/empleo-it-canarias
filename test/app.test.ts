import { describe, expect, it } from 'vitest';
import type { CorpusItem, Offer } from '../src/lib/types';
import { daysLeft, dataFreshness, urgencyOf, formatDate } from '../src/lib/format';
import {
  analyzeSignals,
  buildIndex,
  extractOfficialIds,
  scoreMatches,
  tokenize,
  verifyOfferText,
} from '../src/lib/verify';

const TODAY = new Date('2026-11-19T09:00:00Z');

function corpusItem(overrides: Partial<CorpusItem>): CorpusItem {
  return {
    id: 'boe:BOE-A-2026-1',
    source: 'boe',
    officialId: 'BOE-A-2026-1',
    title: 'Resolución por la que se convoca proceso selectivo en la Escala de Técnicos Medios de Informática',
    organism: 'Universidad de Zaragoza',
    scope: 'estado',
    place: 'Universidades',
    publishedAt: '2026-11-13',
    firstSeenAt: null,
    section: 'II.B Oposiciones y concursos',
    url: 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-1',
    ...overrides,
  };
}

const CORPUS: CorpusItem[] = [
  corpusItem({}),
  corpusItem({
    id: 'boc:BOC-A-2026-233-4030',
    source: 'boc',
    officialId: 'BOC-A-2026-233-4030',
    title: 'Resolución por la que se convoca proceso selectivo en el Cuerpo Superior de Sistemas y Tecnologías de la Información',
    organism: 'Dirección General de la Función Pública',
    scope: 'canarias',
    place: 'Canarias',
    publishedAt: '2026-11-19',
    url: 'https://www.gobiernodecanarias.org/boc/2026/233/4030.html',
  }),
  corpusItem({
    id: 'boc:BOC-A-2026-233-4031',
    source: 'boc',
    officialId: 'BOC-A-2026-233-4031',
    title: 'Resolución por la que se publica la relación definitiva de personas admitidas en el proceso de Enfermería',
    organism: 'Servicio Canario de la Salud',
    scope: 'canarias',
    place: 'Canarias',
    publishedAt: '2026-11-19',
    url: 'https://www.gobiernodecanarias.org/boc/2026/233/4031.html',
  }),
  corpusItem({
    id: 'cabildo:TFE-3247286',
    source: 'cabildo',
    officialId: 'TFE-3247286',
    title: 'Convocatoria pública para la cobertura de quince plazas de Técnico/a de Grado Superior de Sistemas de Información',
    organism: 'Cabildo Insular de Tenerife',
    scope: 'tenerife',
    place: 'Tenerife',
    publishedAt: null,
    firstSeenAt: '2026-11-19',
    url: 'https://sede.tenerife.es/es/tramites/3247286-Convocatoria-publica',
  }),
];

const OFFERS: Offer[] = [
  {
    id: 'boc:BOC-A-2026-233-4030',
    source: 'boc',
    officialId: 'BOC-A-2026-233-4030',
    title: 'Resolución por la que se convoca proceso selectivo en el Cuerpo Superior de Sistemas y Tecnologías de la Información',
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
    grupo: null,
    titulacion: [],
    deadline: '2026-12-18',
    deadlineBasis: 'estimado',
    deadlineQuote: null,
    deadlineDays: 20,
    deadlineStatus: 'abierta',
    it: { level: 'probable', families: ['sistemas'], reasons: [], score: 20, plazaNames: [] },
    excerpt: '',
    hasFullText: true,
  },
];

describe('identificadores', () => {
  it('extrae BOE, BOC y trámites del Cabildo de un enlace', () => {
    const ids = extractOfficialIds(
      'Mira https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-23809 y el BOC-A-2026-233-4030 y https://sede.tenerife.es/es/tramites/3247286-x',
    );
    expect(ids).toContain('BOE-A-2026-23809');
    expect(ids).toContain('BOC-A-2026-233-4030');
    expect(ids).toContain('TFE-3247286');
  });
});

describe('señales del anuncio', () => {
  it('marca como peligro un correo gratuito y un pago por transferencia', () => {
    const signals = analyzeSignals(
      'Enviar CV a empleo.cabildo@gmail.com. Inscripción 50 € por transferencia.',
      [],
      null,
    );
    expect(signals.some((signal) => signal.id === 'email-personal' && signal.severity === 'danger')).toBe(true);
    expect(signals.some((signal) => signal.id === 'pago' && signal.severity === 'danger')).toBe(true);
    expect(signals.some((signal) => signal.id === 'sin-id')).toBe(true);
  });

  it('no acusa a una convocatoria con identificador y dominio oficial', () => {
    const signals = analyzeSignals(
      'Resolución publicada en https://www.gobiernodecanarias.org/boc/2026/233/4030.html con identificador BOC-A-2026-233-4030.',
      ['BOC-A-2026-233-4030'],
      'gobiernodecanarias.org',
    );
    expect(signals.some((signal) => signal.id === 'id-oficial' && signal.severity === 'info')).toBe(true);
    expect(signals.some((signal) => signal.id === 'dominio-oficial')).toBe(true);
    expect(signals.some((signal) => signal.severity === 'danger')).toBe(false);
  });

  it('trata el enlace a la sede del Cabildo como trámite, no como identificador oficial', () => {
    const signals = analyzeSignals('Trámite 3247286 de la sede', ['TFE-3247286'], 'sede.tenerife.es');
    expect(signals.some((signal) => signal.id === 'tramite-sede')).toBe(true);
    expect(signals.some((signal) => signal.id === 'id-oficial')).toBe(false);
  });
});

describe('búsqueda por título', () => {
  it('descarta palabras vacías y conserva las significativas', () => {
    const tokens = tokenize('Resolución de 6 de noviembre por la que se convoca proceso selectivo');
    expect(tokens).not.toContain('resolucion');
    expect(tokens).not.toContain('convocatoria');
    expect(tokens).not.toContain('de');
    expect(tokens.length).toBeLessThan(5);
  });

  it('encuentra el título oficial aunque el anuncio venga recortado', () => {
    const index = buildIndex(CORPUS);
    const matches = scoreMatches(
      'Se convoca proceso selectivo en el Cuerpo Superior de Sistemas y Tecnologías de la Información, turno libre',
      CORPUS,
      index,
      new Set(),
    );
    expect(matches[0].item.officialId).toBe('BOC-A-2026-233-4030');
    expect(matches[0].score).toBeGreaterThan(0.5);
  });

  it('no confunde una convocatoria de informática con una de enfermería', () => {
    const index = buildIndex(CORPUS);
    const matches = scoreMatches('proceso selectivo de enfermería, relación definitiva de admitidos', CORPUS, index, new Set());
    expect(matches[0]?.item.officialId).toBe('BOC-A-2026-233-4031');
  });
});

describe('verificación completa', () => {
  it('reconoce un identificador real', () => {
    const result = verifyOfferText('Publicado en el BOC con referencia BOC-A-2026-233-4030', CORPUS, OFFERS);
    expect(result.verdict).toBe('identificador');
    expect(result.headline).toBe('Consta en el BOC');
    expect(result.matches[0].isOffer).toBe(true);
  });

  it('reconoce un trámite del Cabildo por su enlace', () => {
    const result = verifyOfferText('https://sede.tenerife.es/es/tramites/3247286-Convocatoria-publica', CORPUS, OFFERS);
    expect(result.verdict).toBe('identificador');
    expect(result.headline).toBe('Consta en el Cabildo');
    expect(result.explanation).toContain('trámite');
  });

  it('no encuentra nada cuando el anuncio es inventado', () => {
    const result = verifyOfferText(
      'Se buscan camareros para fin de semana, llamar al 600000000, pago en efectivo.',
      CORPUS,
      OFFERS,
    );
    expect(result.verdict).toBe('sin-constancia');
  });

  it('avisa cuando el texto está vacío', () => {
    expect(verifyOfferText('   ', CORPUS, OFFERS).verdict).toBe('vacio');
  });
});

describe('fechas', () => {
  it('calcula los días que quedan y la urgencia', () => {
    const offer = OFFERS[0];
    expect(daysLeft(offer, TODAY)).toBe(29);
    expect(urgencyOf(offer, TODAY)).toBe('abierta');
    expect(urgencyOf({ ...offer, deadline: '2026-11-21' }, TODAY)).toBe('urgente');
    expect(urgencyOf({ ...offer, deadline: '2026-11-18' }, TODAY)).toBe('cerrada');
    expect(urgencyOf({ ...offer, deadline: null, openByPortal: true }, TODAY)).toBe('abierta-portal');
  });

  it('formatea en español y avisa de datos viejos', () => {
    expect(formatDate('2026-11-19')).toMatch(/19/);
    expect(dataFreshness(new Date().toISOString()).stale).toBe(false);
    expect(dataFreshness('2020-01-01T00:00:00.000Z').stale).toBe(true);
  });
});
