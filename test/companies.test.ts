import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleanUrl, parseCompaniesTs } from '../scripts/lib/companies.mjs';
import {
  companyMatchesOrganism,
  countOffersByCompany,
  islandsOf,
  normalizeCompanyName,
  offersOfCompany,
} from '../src/lib/companies';
import type { Company, CompaniesPayload } from '../src/lib/companies';
import type { Offer } from '../src/lib/types';

const root = join(__dirname, '..');
const payload = JSON.parse(readFileSync(join(root, 'data', 'companies.json'), 'utf8')) as CompaniesPayload;

const CRLF = (text: string) => text.replace(/\n/g, '\r\n');

const FIXTURE = CRLF(`import { Companies, CompanyType, Island, SocialNetworkType } from "./models.ts";

export const companies: Companies = [
  {
    name: "Zeta Soft",
    type: CompanyType.SOFTWARE_DEVELOPMENT,
    website: "https://zeta.example/?utm_source=github&utm_medium=readme",
    hiringFrom: [Island.TENERIFE, Island.GRAN_CANARIA],
    socialNetworks: [
      {
        type: SocialNetworkType.LINKEDIN,
        link: "https://www.linkedin.com/company/zeta",
      },
      {
        type: SocialNetworkType.GITHUB,
        link: "#",
      },
    ],
    jobPage: "https://zeta.example/jobs",
  },
  {
    name: "Alfa Tech",
    type: CompanyType.SOFTWARE_DEVELOPMENT,
    website: "https://alfa.example",
    hiringFrom: [Island.REMOTE],
    socialNetworks: [],
    jobPage: "https://alfa.example/empleo",
  },
];
`);

function offer(organism: string, id = organism): Offer {
  return {
    id: `t:${id}`,
    source: 'tecnoempleo',
    officialId: `T-${id}`,
    title: 'Desarrollador',
    organism,
    scope: 'tenerife',
    place: null,
    publishedAt: null,
    bulletin: '',
    section: '',
    url: 'https://example.test',
    pdfUrl: null,
    plazas: null,
    access: null,
    grupo: null,
    titulacion: [],
    deadline: null,
    deadlineBasis: 'desconocido',
    deadlineQuote: null,
    deadlineDays: null,
    deadlineStatus: 'sin-plazo',
    it: { level: 'confirmado', families: [], reasons: [], score: 10, plazaNames: [] },
    excerpt: '',
    hasFullText: false,
  } as Offer;
}

const company = (name: string): Company => ({
  name,
  website: 'https://example.test',
  hiringFrom: ['Tenerife'],
  jobPage: 'https://example.test/jobs',
  socials: [],
});

describe('parseCompaniesTs', () => {
  it('lee name, website, islas, redes y página de empleo, y ordena por nombre', () => {
    const companies = parseCompaniesTs(FIXTURE);
    expect(companies.map((c) => c.name)).toEqual(['Alfa Tech', 'Zeta Soft']);
    const zeta = companies[1];
    expect(zeta.website).toBe('https://zeta.example/');
    expect(zeta.hiringFrom).toEqual(['Tenerife', 'Gran Canaria']);
    expect(zeta.jobPage).toBe('https://zeta.example/jobs');
    // El enlace "#" es «sin red», no una red.
    expect(zeta.socials).toEqual([{ type: 'Linkedin', url: 'https://www.linkedin.com/company/zeta' }]);
    expect(companies[0].hiringFrom).toEqual(['Remoto']);
    expect(companies[0].socials).toEqual([]);
  });

  it('falla en vez de inventar cuando el formato cambia', () => {
    expect(() => parseCompaniesTs('export const companies = [];')).toThrow();
    expect(() => parseCompaniesTs('nada que ver')).toThrow();
    expect(() => parseCompaniesTs('export const companies = [\n  {\n    name: "X",\n  },\n];')).toThrow();
  });

  it('no pierde una empresa cuya llave viene con otra sangría (pasó en el origen)', () => {
    const odd = CRLF(`export const companies: Companies = [
  {
    name: "Primera",
    type: CompanyType.SOFTWARE_DEVELOPMENT,
    website: "https://primera.example",
    hiringFrom: [Island.TENERIFE],
    socialNetworks: [],
    jobPage: "https://primera.example/jobs",
  },
    {
    name: "Sngular",
    type: CompanyType.SOFTWARE_DEVELOPMENT,
    website: "https://www.sngular.com/es/",
    hiringFrom: [Island.REMOTE],
    socialNetworks: [],
    jobPage: "https://www.sngular.com/es/talento",
  },
];
`);
    expect(parseCompaniesTs(odd).map((c) => `${c.name}:${c.hiringFrom.join('/')}`)).toEqual([
      'Primera:Tenerife', 'Sngular:Remoto',
    ]);
  });

  it('quita los utm del origen', () => {
    expect(cleanUrl('https://x.example/a?utm_source=github&utm_medium=readme&page=2')).toBe('https://x.example/a?page=2');
    expect(cleanUrl('https://x.example/')).toBe('https://x.example/');
  });
});

describe('datos de empresas', () => {
  it('el JSON versionado tiene la lista completa y usable', () => {
    expect(payload.count).toBe(payload.companies.length);
    expect(payload.count).toBeGreaterThanOrEqual(20);
    expect(payload.source.license).toBe('CC0-1.0');
    expect(new Set(payload.companies.map((c) => c.name)).size).toBe(payload.count);
    for (const item of payload.companies) {
      expect(item.name.length).toBeGreaterThan(1);
      expect(item.website).toMatch(/^https?:\/\//);
      expect(item.jobPage).toMatch(/^https?:\/\//);
      expect(item.hiringFrom.length).toBeGreaterThan(0);
      expect(JSON.stringify(item)).not.toMatch(/utm_/);
    }
  });

  it('las islas salen en el orden de la app', () => {
    expect(islandsOf(payload.companies).slice(0, 3)).toEqual(['Tenerife', 'Gran Canaria', 'Remoto']);
  });
});

describe('cruce con las ofertas', () => {
  it('normaliza forma jurídica, acentos y signos', () => {
    expect(normalizeCompanyName('System73 Ltd.')).toBe('system73');
    expect(normalizeCompanyName('SYSTEM 73, S.L.')).toBe('system 73');
    expect(normalizeCompanyName('Técnicas Competitivas')).toBe('tecnicas competitivas');
    expect(normalizeCompanyName('Lean Mind S.L.U.')).toBe('lean mind');
    expect(normalizeCompanyName('  ')).toBe('');
  });

  it('empareja por palabras completas, no por trozos', () => {
    expect(companyMatchesOrganism('Lean Mind', 'Lean Mind')).toBe(true);
    expect(companyMatchesOrganism('Lean Mind', 'LEAN MIND, S.L.')).toBe(true);
    expect(companyMatchesOrganism('Lean Mind', 'Lean Mind Canarias')).toBe(true);
    expect(companyMatchesOrganism('Lean Mind', 'Clean Mind')).toBe(false);
    expect(companyMatchesOrganism('Lean', 'Cleaner')).toBe(false);
    expect(companyMatchesOrganism('Lean Mind', 'Empresa no indicada')).toBe(false);
    expect(companyMatchesOrganism('TecAlliance', 'TecAlliance Iberia')).toBe(true);
  });

  it('cuenta y devuelve las ofertas de cada empresa', () => {
    const companies = [company('System73 Ltd.'), company('Lean Mind'), company('Sin ofertas')];
    const offers = [
      offer('System73 Ltd.'),
      offer('SYSTEM73'),
      offer('Lean Mind Canarias'),
      offer('Otra empresa'),
    ];
    const counts = countOffersByCompany(offers, companies);
    expect(counts.get('System73 Ltd.')).toBe(2);
    expect(counts.get('Lean Mind')).toBe(1);
    expect(counts.get('Sin ofertas')).toBe(0);
    expect(offersOfCompany(offers, companies[1]).map((o) => o.organism)).toEqual(['Lean Mind Canarias']);
  });
});
