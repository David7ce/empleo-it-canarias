import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { OffersPayload, SourcesPayload } from '../src/lib/types';

const root = join(__dirname, '..');
const payload = JSON.parse(readFileSync(join(root, 'data', 'offers.json'), 'utf8')) as OffersPayload;
const sources = JSON.parse(readFileSync(join(root, 'data', 'sources.json'), 'utf8')) as SourcesPayload;
const corpus = JSON.parse(readFileSync(join(root, 'public', 'data', 'corpus.json'), 'utf8')) as {
  count: number;
  fields?: string[];
  items: Array<Record<string, unknown> | unknown[]>;
};

describe('datos generados', () => {
  it('no tiene convocatorias duplicadas y todas tienen fuente y enlace', () => {
    const ids = new Set<string>();
    for (const offer of payload.offers) {
      expect(ids.has(offer.id)).toBe(false);
      ids.add(offer.id);
      expect(offer.officialId.length).toBeGreaterThan(5);
      expect(offer.url).toMatch(/^https:\/\//);
      expect(['boe', 'boc', 'cabildo', 'bop', 'emplea', 'tecnoempleo', 'remotive', 'wwr', 'manual']).toContain(offer.source);
      expect(offer.title.length).toBeGreaterThan(10);
    }
  });

  it('marca cada plazo con su base y no deja fechas imposibles', () => {
    for (const offer of payload.offers) {
      expect(['texto', 'calculado', 'estimado', 'desconocido']).toContain(offer.deadlineBasis);
      if (offer.deadline) {
        expect(offer.deadline).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        if (offer.publishedAt) {
          const diff = Date.parse(offer.deadline) - Date.parse(offer.publishedAt);
          expect(diff).toBeGreaterThanOrEqual(0);
          expect(diff).toBeLessThanOrEqual(180 * 86400000);
        }
      } else {
        expect(offer.deadlineBasis).toBe('desconocido');
        expect(offer.deadlineQuote).toBeNull();
      }
    }
  });

  it('solo incluye convocatorias con una prueba TIC explícita', () => {
    for (const offer of payload.offers) {
      expect(offer.it.families.length).toBeGreaterThan(0);
      expect(offer.it.reasons.length).toBeGreaterThan(0);
      const fromTitleOrPlaza = offer.it.reasons.some((reason) => reason.where !== 'texto');
      if (offer.it.level === 'probable' || offer.it.level === 'confirmado') {
        expect(fromTitleOrPlaza).toBe(true);
      }
    }
  });

  it('el corpus contiene las convocatorias de la lista y su ventana coincide', () => {
    expect(corpus.items.length).toBe(corpus.count);
    expect(corpus.count).toBe(payload.counts.corpus);

    const fields = corpus.fields;
    const items = fields
      ? (corpus.items as unknown[][]).map((row) => Object.fromEntries(fields.map((field, index) => [field, row[index]])))
      : (corpus.items as Array<Record<string, unknown>>);
    const corpusIds = new Set(items.map((item) => String(item.id)));
    for (const offer of payload.offers) expect(corpusIds.has(offer.id)).toBe(true);

    const boc = items.filter((item) => item.source === 'boc');
    expect(boc.length).toBeGreaterThan(0);
    // Los enlaces del BOC se sirven desde gobiernodecanarias.org.
    for (const item of boc) expect(String(item.url)).toMatch(/gobiernodecanarias\.org/);
  });

  it('describe las fuentes declaradas y su última ejecución', () => {
    const expected = ['boe', 'boc', 'cabildo', 'bop', 'emplea', 'tecnoempleo', 'remotive', 'wwr', 'manual'];
    expect(sources.sources.map((source) => source.id)).toEqual(expected);
    // Las que no dependen de red pueden faltar en una ejecución parcial, pero
    // las de boletín siempre se reportan.
    for (const id of ['boe', 'boc', 'cabildo', 'bop']) {
      expect(sources.report.sources[id]).toBeTruthy();
    }
    for (const source of sources.sources) {
      expect(source.caveat.length).toBeGreaterThan(20);
    }
    expect(sources.manualSources.length).toBeGreaterThan(3);
    expect(sources.generatedAt).toBe(payload.generatedAt);
  });
});


