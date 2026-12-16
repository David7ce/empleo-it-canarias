import { describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import {
  detectDeadline,
  detectWorkMode,
  kindFromType,
  parseEmpleaDetail,
  parseEmpleaList,
  parseRelativeDate,
} from '../scripts/lib/emplea.mjs';
import { REMOTIVE_CATEGORIES, collectRemotive, isReachableFromSpain } from '../scripts/lib/remotive.mjs';
import { collectWwr, familyFromCategory, parseWwr, splitCompany } from '../scripts/lib/wwr.mjs';
import {
  familyFromText,
  isoFromSpanishDate,
  parseTecnoempleoPage,
  workModeFromBadge,
} from '../scripts/lib/tecnoempleo.mjs';
import { normalizeManualOffer } from '../scripts/lib/manual.mjs';

const fixture = (name) => readFileSync(join(__dirname, 'fixtures', name), 'utf8');

describe('Tecnoempleo', () => {
  it('lee las tarjetas con empresa, fecha, modalidad y extracto', () => {
    const items = parseTecnoempleoPage(fixture('tecnoempleo-list.html'));
    expect(items).toHaveLength(3);
    const first = items[0];
    expect(first.url).toMatch(/^https:\/\/www\.tecnoempleo\.com\/.+\/rf-[a-f0-9]+$/);
    expect(first.title.length).toBeGreaterThan(5);
    expect(first.company).toBeTruthy();
    expect(first.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(first.text.length).toBeGreaterThan(40);
    expect(new Set(items.map((item) => item.id)).size).toBe(3);
  });

  it('traduce la fecha y la modalidad sin inventar', () => {
    expect(isoFromSpanishDate('23/11/2026')).toBe('2026-11-23');
    expect(isoFromSpanishDate('sin fecha')).toBeNull();
    expect(workModeFromBadge('100% remoto')).toBe('remoto');
    expect(workModeFromBadge('Híbrido')).toBe('hibrido');
    expect(workModeFromBadge('Presencial')).toBe('presencial');
    expect(workModeFromBadge('Jornada completa')).toBeNull();
  });

  it('deduce la familia del sector a partir de la categoría y las etiquetas', () => {
    expect(familyFromText('Big Data Databricks AWS')).toBe('datos');
    expect(familyFromText('Ciberseguridad SOC')).toBe('ciberseguridad');
    expect(familyFromText('DevOps cloud')).toBe('sistemas');
    expect(familyFromText('React TypeScript')).toBe('desarrollo');
  });
});

describe('Cabildo Emplea', () => {
  it('lee los anuncios del listado, sin duplicar el que se repite en la cabecera', () => {
    const items = parseEmpleaList(fixture('emplea-list.html'));
    expect(items.length).toBeGreaterThanOrEqual(10);
    expect(items[0]).toMatchObject({ id: '24228', url: 'https://cabildoemplea.es/anuncio/24228/bolsa-de-empleo-diferentes-perfiles-profesionales-grupo-canaauto' });
    expect(items[0].title.length).toBeGreaterThan(5);
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
  });

  it('lee la ficha: empresa, lugar, fecha relativa y texto', () => {
    const detail = parseEmpleaDetail(fixture('emplea-detail.html'));
    expect(detail.title).toBe('Cocinero/a');
    expect(detail.type).toBe('Empresas');
    expect(detail.place).toBe('Guía de Isora');
    expect(detail.relative).toMatch(/hace \d+ (hora|dia|día|minuto)/i);
    expect(detail.description.length).toBeGreaterThan(200);
  });

  it('traduce la fecha relativa a ISO y no inventa si no la entiende', () => {
    const now = new Date('2026-11-23T12:00:00Z');
    expect(parseRelativeDate('hace 9 horas', now)).toBe('2026-11-23');
    expect(parseRelativeDate('hace 3 días', now)).toBe('2026-11-20');
    expect(parseRelativeDate('hace 2 semanas', now)).toBe('2026-11-09');
    expect(parseRelativeDate('ayer', now)).toBe('2026-11-22');
    expect(parseRelativeDate('12/11/2026', now)).toBe('2026-11-12');
    expect(parseRelativeDate('cuando pueda', now)).toBeNull();
  });

  it('solo afirma modalidad cuando el anuncio la nombra', () => {
    expect(detectWorkMode('Puesto 100% teletrabajo desde casa')).toBe('remoto');
    expect(detectWorkMode('Modelo híbrido, 2 días en oficina')).toBe('hibrido');
    expect(detectWorkMode('Trabajo presencial en Adeje')).toBe('presencial');
    expect(detectWorkMode('Incorporación inmediata')).toBeNull();
  });

  it('lee el plazo solo si es una fecha final explícita', () => {
    expect(detectDeadline('Plazo de solicitud hasta el 5 de diciembre de 2026.')).toBe('2026-12-05');
    expect(detectDeadline('Interesados enviar currículum.')).toBeNull();
  });

  it('distingue empresa de administración sin adivinar', () => {
    expect(kindFromType('Empresas')).toBe('privada');
    expect(kindFromType('Administración pública')).toBe('publica');
    expect(kindFromType('Otras entidades')).toBeNull();
  });
});

describe('Remotive', () => {
  it('rechaza lo que exige residir fuera, y acepta lo que incluye Europa', () => {
    expect(isReachableFromSpain('Worldwide')).toBe(true);
    expect(isReachableFromSpain('LATAM, Europe, USA, Canada, APAC')).toBe(true);
    expect(isReachableFromSpain('USA, Canada, USA timezones')).toBe(false);
    expect(isReachableFromSpain('USA')).toBe(false);
  });

  it('usa las etiquetas reales de la API, no slugs', () => {
    expect(REMOTIVE_CATEGORIES['Software Development']).toBe('desarrollo');
    expect(REMOTIVE_CATEGORIES['Information Technology']).toBe('sistemas');
    expect(REMOTIVE_CATEGORIES.Marketing).toBeUndefined();
  });

  it('se queda con las ofertas TIC alcanzables y descarta el resto', async () => {
    const payload = fixture('remotive.json');
    const cache = { get: async (_url, _fetcher) => payload };
    const { offers } = await collectRemotive({ cache, log: () => {} });
    expect(offers.length).toBeGreaterThan(0);
    for (const offer of offers) {
      expect(offer.source).toBe('remotive');
      expect(offer.workMode).toBe('remoto');
      expect(offer.it.level).toBe('confirmado');
    }
  });
});

describe('We Work Remotely', () => {
  it('separa empresa y puesto, y entiende la región', () => {
    expect(splitCompany('Toptal: Cryptography Specialist for AI lab')).toEqual({
      company: 'Toptal',
      title: 'Cryptography Specialist for AI lab',
    });
    expect(splitCompany('Backend Developer')).toEqual({ company: null, title: 'Backend Developer' });
    expect(familyFromCategory('Full-Stack Programming')).toBe('desarrollo');
    expect(familyFromCategory('DevOps and Sysadmin')).toBe('sistemas');
    expect(familyFromCategory('Design')).toBeNull();
  });

  it('lee el RSS y no deja pasar las regiones que no incluyen Europa', async () => {
    const items = parseWwr(fixture('wwr.rss'));
    expect(items.length).toBe(2);
    expect(items[0].url).toMatch(/^https?:\/\//);
    expect(items[0].company).toBeTruthy();
    expect(items[0].title).not.toContain(':');

    const cache = { get: async (_url, _fetcher) => fixture('wwr.rss') };
    const { offers } = await collectWwr({ cache, log: () => {} });
    for (const offer of offers) {
      expect(offer.workMode).toBe('remoto');
      expect(offer.scope).toBe('remoto');
    }
  });
});

describe('Ofertas añadidas a mano', () => {
  it('exige título y URL, y deduce la modalidad del texto', () => {
    expect(normalizeManualOffer({ title: 'Dev', url: 'no-es-url' }, '2026-11-23')).toBeNull();
    expect(normalizeManualOffer({ title: '', url: 'https://x.test' }, '2026-11-23')).toBeNull();

    const offer = normalizeManualOffer(
      {
        title: 'Desarrollador/a backend',
        url: 'https://ejemplo.test/oferta',
        company: 'ACME',
        place: 'La Laguna',
        text: 'Puesto en remoto con visitas puntuales.',
      },
      '2026-11-23',
    );
    expect(offer).toMatchObject({ mode: 'remoto', kind: 'privada', addedAt: '2026-11-23' });
  });

  it('se lee desde data/manual/offers.json y solo aparece si es TIC', async () => {
    const { collectManual } = await import('../scripts/lib/manual.mjs');
    const root = await mkdtemp(join(tmpdir(), 'empleo-manual-'));
    await mkdir(join(root, 'data', 'manual'), { recursive: true });
    await writeFile(
      join(root, 'data', 'manual', 'offers.json'),
      JSON.stringify([
        { title: 'Administrativo/a', url: 'https://ejemplo.test/a', text: 'Atención al público.' },
        {
          title: 'Técnico/a de sistemas',
          url: 'https://ejemplo.test/b',
          company: 'ACME',
          place: 'Santa Cruz de Tenerife',
          text: 'Administración de sistemas Linux y redes.',
        },
      ]),
      'utf8',
    );
    const { offers, stats } = await collectManual({ root, log: () => {} });
    expect(stats.items).toBe(2);
    expect(offers).toHaveLength(1);
    expect(offers[0].title).toBe('Técnico/a de sistemas');
    expect(offers[0].source).toBe('manual');
  });
});

describe('Tecnoempleo por provincias', () => {
  it('reads both provinces, tags their scope and keeps an offer listed twice once', async () => {
    const { collectTecnoempleo, TECNOEMPLEO_PROVINCES } = await import('../scripts/lib/tecnoempleo.mjs');
    const html = fixture('tecnoempleo-list.html');
    const requested = [];
    const cache = { get: (url, load) => load() };
    // Same listing for both provinces: every Las Palmas card is a duplicate.
    const fetchPage = async (url) => { requested.push(url); return url.includes('pagina=') ? '' : html; };
    const { offers, corpus, stats } = await collectTecnoempleo({ cache, fetchPage, pause: async () => {}, provinces: TECNOEMPLEO_PROVINCES });
    expect(TECNOEMPLEO_PROVINCES.map((p) => p.scope)).toEqual(['tenerife', 'canarias']);
    expect(requested.some((u) => u.endsWith('/las-palmas'))).toBe(true);
    expect(offers.length).toBeGreaterThan(0);
    expect(offers.every((o) => o.scope === 'tenerife')).toBe(true);
    expect(new Set(offers.map((o) => o.officialId)).size).toBe(offers.length);
    expect(corpus.length).toBe(offers.length);
    expect(stats.byProvince['las-palmas']).toBe(0);
  });

  it('a Las Palmas offer carries scope canarias and its province, and a failing province does not stop the rest', async () => {
    const { collectTecnoempleo, TECNOEMPLEO_PROVINCES } = await import('../scripts/lib/tecnoempleo.mjs');
    const html = fixture('tecnoempleo-list.html');
    const cache = { get: (url, load) => load() };
    const fetchPage = async (url) => {
      if (url.includes('sta.-cruz')) throw new Error('503');
      return url.includes('pagina=') ? '' : html;
    };
    const { offers, stats } = await collectTecnoempleo({ cache, fetchPage, pause: async () => {}, provinces: TECNOEMPLEO_PROVINCES });
    expect(stats.errors[0]).toMatch(/503/);
    expect(offers.length).toBeGreaterThan(0);
    expect(offers[0]).toMatchObject({ scope: 'canarias', place: 'Provincia de Las Palmas' });
  });

  it('keeps reading a province past a page already listed in the other one, and ends quietly on the 404', async () => {
    const { collectTecnoempleo, TECNOEMPLEO_PROVINCES } = await import('../scripts/lib/tecnoempleo.mjs');
    const shared = fixture('tecnoempleo-list.html').repeat(4); // 12 cards: a full page
    const local = shared.replace(/<a name="rf-/g, '<a name="rf-fff');
    const cache = { get: (url, load) => load() };
    const fetchPage = async (url) => {
      if (url.endsWith('pagina=2') && url.includes('las-palmas')) return local;
      if (url.includes('pagina=')) throw Object.assign(new Error('HTTP 404'), { status: 404 });
      return shared;
    };
    const { stats } = await collectTecnoempleo({ cache, fetchPage, pause: async () => {}, provinces: TECNOEMPLEO_PROVINCES });
    expect(stats.byProvince['las-palmas']).toBe(3);
    expect(stats.errors).toEqual([]);
  });
});
