/**
 * companies.mjs — read the tech-companies-canarias list into the shape this app uses.
 *
 * That project keeps its data in `src/companies.ts` (TypeScript with `const enum`,
 * so Node cannot import it) and generates its README from it. Parsing the data file
 * is more faithful than scraping the generated table: the icons there only say
 * which social network exists, not its URL.
 *
 * The source is CC0 1.0: copying the list into this repo needs no attribution, but
 * the generated JSON keeps the provenance anyway.
 */

const ISLANDS = {
  EL_HIERRO: 'El Hierro',
  LA_PALMA: 'La Palma',
  LA_GOMERA: 'La Gomera',
  TENERIFE: 'Tenerife',
  GRAN_CANARIA: 'Gran Canaria',
  FUERTEVENTURA: 'Fuerteventura',
  LANZAROTE: 'Lanzarote',
  LA_GRACIOSA: 'La Graciosa',
  REMOTE: 'Remoto',
};

const SOCIALS = {
  FACEBOOK: 'Facebook',
  GITHUB: 'Github',
  INSTAGRAM: 'Instagram',
  LINKEDIN: 'Linkedin',
  TWITTER: 'Twitter',
  YOUTUBE: 'YouTube',
};

/** Drops tracking parameters; the list's links carry utm_* from the README. */
export function cleanUrl(url) {
  try {
    const parsed = new URL(url.trim());
    for (const key of [...parsed.searchParams.keys()]) {
      if (/^utm_/i.test(key)) parsed.searchParams.delete(key);
    }
    return parsed.toString();
  } catch {
    return url.trim();
  }
}

const field = (block, name) => {
  const match = new RegExp(`${name}:\\s*"([^"]*)"`).exec(block);
  return match ? match[1] : null;
};

/**
 * @param source contents of `src/companies.ts`
 * @returns companies sorted by name, with island and social labels in Spanish UI terms
 * @throws  when the file does not look like the upstream data (better to stop)
 */
export function parseCompaniesTs(source) {
  const start = source.indexOf('export const companies');
  const end = source.lastIndexOf('];');
  if (start < 0 || end < start) throw new Error('no encuentro el array `export const companies = [`');

  const body = source.slice(start, end);
  // Cada empresa empieza por `{` y una línea `    name:`; la indentación del
  // corchete varía en el origen (una entrada llegó con 4 espacios en vez de 2),
  // así que el ancla es el campo `name`, no la sangría.
  const starts = [...body.matchAll(/\{\s*\r?\n\s*name:/g)].map((match) => match.index);
  if (!starts.length) throw new Error('el array de empresas está vacío o ha cambiado de formato');
  const blocks = starts.map((from, i) => body.slice(from, i + 1 < starts.length ? starts[i + 1] : body.length));

  const companies = blocks.map((raw, index) => {
    // Hasta el cierre de la empresa: `  },` o lo que quede del bloque.
    const close = raw.search(/^\s{2,4}\},?\s*$/m);
    const block = close < 0 ? raw : raw.slice(0, close);
    const name = field(block, 'name');
    const website = field(block, 'website');
    const jobPage = field(block, 'jobPage');
    if (!name || !website || !jobPage) {
      throw new Error(`empresa #${index + 1} sin name/website/jobPage`);
    }
    const hiring = /hiringFrom:\s*\[([^\]]*)\]/.exec(block);
    if (!hiring) throw new Error(`${name}: sin hiringFrom`);
    const hiringFrom = [...hiring[1].matchAll(/Island\.([A-Z_]+)/g)].map((m) => {
      const label = ISLANDS[m[1]];
      if (!label) throw new Error(`${name}: isla desconocida ${m[1]}`);
      return label;
    });
    const socials = [...block.matchAll(/\{\s*type:\s*SocialNetworkType\.([A-Z]+),\s*link:\s*"([^"]*)"\s*,?\s*\}/g)]
      .map((m) => ({ type: SOCIALS[m[1]] ?? m[1], url: cleanUrl(m[2]) }))
      .filter((social) => social.url && social.url !== '#');
    return { name, website: cleanUrl(website), hiringFrom, jobPage: cleanUrl(jobPage), socials };
  });

  const names = new Set();
  for (const company of companies) {
    const key = company.name.toLowerCase();
    if (names.has(key)) throw new Error(`empresa duplicada: ${company.name}`);
    names.add(key);
  }
  return companies.sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
