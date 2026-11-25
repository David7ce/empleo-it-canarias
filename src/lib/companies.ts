import type { Offer } from './types';

/**
 * Empresas tecnológicas de Canarias (lista externa, ver `data/companies.json`).
 * El objetivo es cerrar el círculo: la app dice qué se publica, la lista dice a
 * quién se le puede escribir aunque no publique nada en un boletín.
 */
export interface CompanySocial {
  type: string;
  url: string;
}

export interface Company {
  name: string;
  website: string;
  hiringFrom: string[];
  jobPage: string;
  socials: CompanySocial[];
}

export interface CompaniesPayload {
  generatedAt: string;
  source: { repo: string; commit: string | null; license: string; file: string };
  count: number;
  companies: Company[];
}

/** Orden de las islas en los filtros: primero las dos grandes, luego el resto. */
export const ISLAND_ORDER = [
  'Tenerife',
  'Gran Canaria',
  'Remoto',
  'La Palma',
  'La Gomera',
  'El Hierro',
  'Fuerteventura',
  'Lanzarote',
  'La Graciosa',
];

const LEGAL_SUFFIXES = new Set([
  'sl', 's l', 'slu', 's l u', 'sa', 's a', 'sau', 's a u',
  'sociedad limitada', 'limited', 'ltd', 'inc', 'gmbh', 'srl', 's r l', 'slne',
]);
const LEGAL_INITIALS = new Set(['sl', 'slu', 'sa', 'sau']);

/**
 * Nombre comparable: sin acentos, sin signos, sin forma jurídica.
 * `System73 Ltd.` y `SYSTEM 73, S.L.` tienen que encontrarse.
 */
export function normalizeCompanyName(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' y ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const tokens = base.split(' ').filter(Boolean);
  while (tokens.length > 1 && LEGAL_SUFFIXES.has(tokens[tokens.length - 1])) tokens.pop();
  // `S. L.` llega como tres palabras sueltas: solo se quitan si forman una forma conocida.
  if (tokens.length > 2) {
    const initials: string[] = [];
    while (tokens.length > 1 && /^[slau]$/.test(tokens[tokens.length - 1]) && initials.length < 3) {
      initials.unshift(tokens.pop() as string);
    }
    if (!(initials.length >= 2 && LEGAL_INITIALS.has(initials.join('')))) tokens.push(...initials);
  }
  return tokens.join(' ');
}

/**
 * ¿La empresa es el organismo de la oferta? Se compara el nombre normalizado por
 * palabras completas: `Lean Mind` sí, `Lean` dentro de `Clean` no.
 */
export function companyMatchesOrganism(company: string, organism: string): boolean {
  const needle = normalizeCompanyName(company);
  const haystack = normalizeCompanyName(organism);
  if (!needle || !haystack) return false;
  return haystack === needle
    || haystack.startsWith(`${needle} `)
    || haystack.endsWith(` ${needle}`)
    || haystack.includes(` ${needle} `);
}

/** Ofertas del payload que mencionan esa empresa como organismo. */
export function offersOfCompany(offers: Offer[], company: Company): Offer[] {
  return offers.filter((offer) => companyMatchesOrganism(company.name, offer.organism));
}

/** Cuántas ofertas tiene cada empresa, por nombre exacto de la lista. */
export function countOffersByCompany(offers: Offer[], companies: Company[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const company of companies) counts.set(company.name, offersOfCompany(offers, company).length);
  return counts;
}

/** Islas presentes en la lista, en el orden de `ISLAND_ORDER`. */
export function islandsOf(companies: Company[]): string[] {
  const present = new Set(companies.flatMap((company) => company.hiringFrom));
  const known = ISLAND_ORDER.filter((island) => present.has(island));
  const unknown = [...present].filter((island) => !ISLAND_ORDER.includes(island)).sort((a, b) => a.localeCompare(b, 'es'));
  return [...known, ...unknown];
}
