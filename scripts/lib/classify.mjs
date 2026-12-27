/**
 * Clasificación TIC de una convocatoria.
 *
 * Cada familia es una lista de [término, peso]. El peso expresa lo inequívoco
 * que es el término: "ciberseguridad" (4) no admite duda, "datos" (1) sí.
 * Un acierto en el título vale triple que uno en el cuerpo, porque el título es
 * lo que el organismo usa para decir de qué va la plaza.
 *
 * El resultado no es un booleano: se devuelven las familias y los términos que
 * lo justifican, para que la persona pueda comprobar por qué la app ha decidido
 * que una plaza es (o no es) del sector.
 */
import { normalize } from './text.mjs';
import { extractPlazaNames } from './parse.mjs';

/** @typedef {'desarrollo'|'sistemas'|'redes'|'ciberseguridad'|'datos'|'soporte'|'gestion-tic'|'geo'|'electronica'|'docencia-tic'} Family */

export const FAMILY_LABELS = {
  desarrollo: 'Desarrollo de software',
  sistemas: 'Sistemas e infraestructura',
  redes: 'Redes y telecomunicaciones',
  ciberseguridad: 'Ciberseguridad',
  datos: 'Datos, IA y analítica',
  soporte: 'Soporte y microinformática',
  'gestion-tic': 'Gestión TIC y digitalización',
  geo: 'Información geográfica',
  electronica: 'Electrónica y mantenimiento',
  'docencia-tic': 'Docencia TIC',
};

/** Familia -> términos con peso 1..5. */
export const TERMS = {
  desarrollo: [
    ['desarrollador', 5],
    ['desarrolladora', 5],
    ['desarrollo de software', 5],
    ['desarrollo de aplicaciones', 5],
    ['desarrollo web', 5],
    ['programador', 5],
    ['programadora', 5],
    ['analista programador', 5],
    ['ingenieria del software', 5],
    ['full stack', 5],
    ['frontend', 4],
    ['backend', 4],
    ['aplicaciones informaticas', 5],
    ['software', 4],
    ['aplicaciones moviles', 4],
    ['java', 3],
    ['python', 3],
    ['javascript', 3],
    ['typescript', 3],
    ['php', 3],
    ['dotnet', 3],
    ['sql', 3],
    ['kotlin', 3],
    ['swift', 3],
  ],
  sistemas: [
    ['sistemas informaticos', 5],
    ['administrador de sistemas', 5],
    ['administracion de sistemas', 5],
    ['tecnico de sistemas', 5],
    ['tecnico en sistemas', 5],
    ['operador de sistemas', 5],
    ['explotacion informatica', 5],
    ['infraestructura informatica', 5],
    ['infraestructuras informaticas', 5],
    ['microinformatica', 5],
    ['virtualizacion', 4],
    ['servidores', 3],
    ['linux', 3],
    ['windows server', 3],
    ['vmware', 3],
    ['red hat', 3],
    ['hardware', 2],
    ['sistemas', 2],
  ],
  redes: [
    ['redes informaticas', 5],
    ['redes de comunicaciones', 5],
    ['telecomunicaciones', 5],
    ['telematica', 5],
    ['ingeniero tecnico de telecomunicaciones', 5],
    ['comunicaciones moviles', 4],
    ['networking', 4],
    ['cisco', 3],
    ['fibra optica', 3],
    ['radiocomunicaciones', 4],
    ['redes', 2],
  ],
  ciberseguridad: [
    ['ciberseguridad', 5],
    ['seguridad informatica', 5],
    ['seguridad de la informacion', 4],
    ['seguridad de las tecnologias de la informacion', 5],
    ['centro de operaciones de seguridad', 5],
    ['respuesta a incidentes', 5],
    ['pentesting', 4],
    ['hacking etico', 5],
    ['siem', 4],
    ['ciso', 4],
    ['iso 27001', 3],
    ['esquema nacional de seguridad', 3],
  ],
  datos: [
    ['ciencia de datos', 5],
    ['cientifico de datos', 5],
    ['cientifica de datos', 5],
    ['big data', 5],
    ['business intelligence', 4],
    ['inteligencia artificial', 5],
    ['machine learning', 4],
    ['aprendizaje automatico', 4],
    ['analitica de datos', 4],
    ['gestion de datos', 3],
    ['bases de datos', 4],
    ['base de datos', 3],
    ['administrador de bases de datos', 5],
    ['power bi', 3],
    ['estadistica', 2],
    ['datos', 1],
  ],
  soporte: [
    ['soporte tecnico', 5],
    ['soporte a usuarios', 5],
    ['soporte informatico', 5],
    ['atencion a usuarios informaticos', 5],
    ['helpdesk', 4],
    ['help desk', 4],
    ['centro de atencion a usuarios', 4],
    ['tecnico auxiliar informatico', 5],
    ['tecnico auxiliar de informatica', 5],
    ['operador informatico', 5],
    ['asistencia tecnica informatica', 5],
    ['cau', 3],
  ],
  'gestion-tic': [
    ['tecnologias de la informacion y las comunicaciones', 5],
    ['tecnologias de la informacion', 4],
    ['tecnología de la información', 4],
    ['sistemas de informacion', 4],
    ['transformacion digital', 4],
    ['administracion electronica', 4],
    ['digitalizacion', 3],
    ['gobierno de las tic', 5],
    ['jefe de proyecto', 2],
    ['jefatura de proyecto', 2],
    ['informatica', 4],
    ['informatico', 4],
    ['informatica forense', 5],
    ['tic', 3],
  ],
  geo: [
    ['sistemas de informacion geografica', 5],
    ['informacion geografica', 4],
    ['cartografia', 3],
    ['teledeteccion', 4],
    ['geodesia', 3],
    ['sig', 3],
  ],
  electronica: [
    ['mantenimiento electronico', 5],
    ['electronica', 4],
    ['instrumentacion', 3],
    ['domotica', 3],
  ],
  'docencia-tic': [
    ['profesor de informatica', 5],
    ['profesores de informatica', 5],
    ['catedratico de informatica', 5],
    ['docencia en informatica', 5],
    ['ciclo formativo de informatica', 4],
  ],
};

/** Familias que se consideran "del sector" y cuáles "relacionadas". */
export const CORE_FAMILIES = new Set(['desarrollo', 'sistemas', 'redes', 'ciberseguridad', 'datos', 'soporte', 'gestion-tic']);
export const RELATED_FAMILIES = new Set(['geo', 'electronica', 'docencia-tic']);

export const CLASSIFIER_VERSION = 8;

/** Términos de una sola palabra que sí valen como prueba dentro del texto. */
const BODY_SINGLE_WORDS = new Set([
  'ciberseguridad',
  'microinformatica',
  'programador',
  'programadora',
  'desarrollador',
  'desarrolladora',
  'software',
  'pentesting',
  'helpdesk',
  'cau',
  'siem',
  'gis',
  'vmware',
  'linux',
  'telecomunicaciones',
]);

/**
 * Un término sirve como prueba en el cuerpo solo si es una expresión
 * compuesta ("administrador de sistemas") o una palabra que no aparece por
 * casualidad. Todo lo demás vale únicamente en el título, que es donde el
 * organismo dice de qué va la plaza.
 */
function isBodyTerm(term, weight) {
  if (weight < 3) return false;
  const norm = normalize(term);
  if (norm.length < 4) return false; // evita que "c#" se convierta en "c"
  if (norm.includes(' ')) return true;
  return BODY_SINGLE_WORDS.has(norm);
}

function countHits(normalizedText, term) {
  if (!normalizedText || !term) return 0;
  const needle = normalize(term);
  if (needle.length < 2) return 0;
  // Búsqueda por palabra completa: evita que "redes" case con "residencias"
  // o que "tic" case dentro de otra palabra.
  const re = new RegExp(`(^|[^a-z0-9])${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`, 'g');
  let hits = 0;
  while (re.exec(normalizedText)) {
    hits += 1;
    if (hits >= 4) break;
  }
  return hits;
}

/**
 * @param {string} title - título publicado por el organismo
 * @param {string} [body] - texto completo de la disposición, si se ha descargado
 */
export function classifyIT(title, body = '') {
  // "Técnico/a de sistemas" es como se publica un puesto de verdad, pero el
  // término del catálogo no lleva el sufijo de género: se quita antes de
  // normalizar para no perder la mitad de las plazas privadas.
  const t = normalize(String(title ?? '').replace(/\/(?:a|o)\b/gi, ''));
  const b = normalize(body);
  /** @type {Record<string, number>} */
  const families = /** @type {any} */ ({});
  const reasons = [];
  let titleScore = 0;
  let bodyScore = 0;

  for (const [family, terms] of Object.entries(TERMS)) {
    let famTitle = 0;
    let famBody = 0;
    for (const [term, weight] of terms) {
      const inTitle = countHits(t, term);
      if (inTitle > 0) {
        famTitle += weight * inTitle;
        reasons.push({ term, family, where: 'titulo', weight });
      } else if (isBodyTerm(term, weight)) {
        // Del cuerpo solo cuentan los términos inequívocos: en un BOE de
        // 8 páginas "datos", "redes" o "electrónica" aparecen de pasada, y
        // "sede electrónica" no es una plaza de electrónica.
        const inBody = countHits(b, term);
        if (inBody > 0) {
          famBody += weight;
          reasons.push({ term, family, where: 'texto', weight });
        }
      }
    }
    if (famTitle > 0) titleScore += famTitle;
    if (famBody > 0) bodyScore += Math.min(famBody, 6);
    if (famTitle > 0 || famBody > 0) families[family] = famTitle * 3 + Math.min(famBody, 6);
  }

  // "informacion" no es informática; si el único indicio es la familia
  // gestión-tic por esa palabra, no cuenta.
  const onlyWeakInformatica =
    Object.keys(families).length === 1 &&
    families['gestion-tic'] != null &&
    !/informatic|tecnologias? de la informacion|sistemas de informacion|tic\b/.test(t);

  const titleFamilies = reasons.filter((r) => r.where === 'titulo');
  const coreTitle = titleFamilies.some((r) => CORE_FAMILIES.has(r.family) && r.weight >= 3);
  const strongBodyTerms = reasons.filter((r) => r.where === 'texto' && r.weight >= 4);

  let level = null;
  if (!onlyWeakInformatica && titleScore >= 12) level = 'confirmado';
  else if (!onlyWeakInformatica && (coreTitle || titleScore >= 5)) level = 'probable';
  else if (!onlyWeakInformatica && strongBodyTerms.length >= 2) level = 'posible';

  if (!level) return { isIT: false, level: null, families: [], reasons: [], score: 0 };

  // Prioriza familias con respaldo en el título, luego por puntuación.
  const ordered = Object.entries(families)
    .sort((a, b2) => {
      const aTitle = reasons.some((r) => r.family === a[0] && r.where === 'titulo') ? 1 : 0;
      const bTitle = reasons.some((r) => r.family === b2[0] && r.where === 'titulo') ? 1 : 0;
      return bTitle - aTitle || b2[1] - a[1];
    })
    .map(([f]) => f);

  return {
    isIT: true,
    level,
    families: ordered,
    related: ordered.every((f) => RELATED_FAMILIES.has(f)),
    reasons: dedupeReasons(reasons),
    score: titleScore * 3 + bodyScore,
  };
}

const LEVEL_RANK = { posible: 1, probable: 2, confirmado: 3 };

/**
 * Clasificación final de una convocatoria: primero el título, y si el nombre
 * de la plaza aparece en el texto, también ese nombre. Se queda con la lectura
 * más fuerte de las dos y devuelve los nombres de plaza encontrados, que la UI
 * muestra como prueba ("plaza: Técnico/a de Sistemas").
 */
export function classifyOffer(title, body = '') {
  const plazaNames = extractPlazaNames(body);
  const direct = classifyIT(title, body);
  let best = direct;
  if (plazaNames.length) {
    const viaPlazas = classifyIT(plazaNames.join(' | '));
    const better =
      viaPlazas.isIT &&
      (!direct.isIT || (LEVEL_RANK[viaPlazas.level] ?? 0) > (LEVEL_RANK[direct.level] ?? 0));
    if (better) {
      best = { ...viaPlazas, reasons: viaPlazas.reasons.map((r) => ({ ...r, where: 'plaza' })) };
    }
    // Si el texto nombra plazas y ninguna es TIC, los indicios sueltos del
    // cuerpo (una "seguridad informática" en el temario) no bastan.
    if (!best.isIT || (best.level === 'posible' && best.reasons.every((r) => r.where === 'texto'))) {
      return { isIT: false, level: null, families: [], reasons: [], score: 0, plazaNames };
    }
  }
  return { ...best, plazaNames };
}

function dedupeReasons(reasons) {
  const seen = new Set();
  const out = [];
  for (const r of reasons) {
    const key = `${r.family}:${r.term}:${r.where}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out.sort((a, b) => Number(b.where === 'titulo') - Number(a.where === 'titulo') || b.weight - a.weight);
}

/** Palabras que indican que una disposición es una convocatoria de empleo. */
const EMPLOYMENT_TERMS = [
  'plazas',
  'plaza',
  'proceso selectivo',
  'pruebas selectivas',
  'oposicion',
  'concurso oposicion',
  'bolsa de empleo',
  'bolsa de trabajo',
  'lista de empleo',
  'provision de puestos',
  'provision de puesto',
  'promocion interna',
  'estabilizacion',
  'personal laboral',
  'personal funcionario',
  'personal estatutario',
  'contratacion de personas',
  'contratos de trabajo',
  'cobertura de plazas',
];

/** Materias que comparten vocabulario con las convocatorias pero no lo son. */
const NOT_EMPLOYMENT = [
  'subvencion',
  'subvenciones',
  'ayudas',
  'becas',
  'premios',
  'servicios minimos',
  'licitacion',
  'contrato menor',
  'convenio de colaboracion',
  'concesion de',
];

/**
 * Publicaciones de resultado, no de oferta: nombramientos, listas de
 * admitidos, tribunales y calificaciones. Comparten palabras con las
 * convocatorias y llenarían la lista de ruido.
 */
const RESULT_MARKERS = [
  'nombramiento',
  'nombramientos',
  'relacion definitiva',
  'relacion provisional',
  'lista definitiva',
  'lista provisional',
  'personas admitidas',
  'personas excluidas',
  'aspirantes que han superado',
  'tribunal calificador',
  'calificaciones',
  'adjudicacion de destinos',
  'resolucion de recurso',
  'modificacion de la composicion',
  'lista de aprobados',
  'bolsa de vacaciones',
];

export function isResultNotice(title) {
  const t = normalize(title);
  return RESULT_MARKERS.some((marker) => hasTerm(t, marker));
}

const OFFER_MARKERS = [
  'convoca',
  'convocan',
  'convocatoria',
  'pruebas selectivas',
  'proceso selectivo',
  'bolsa de empleo',
  'bolsa de trabajo',
  'bases',
  'provision',
  'proveer',
  'plazas',
  'plaza',
  'oferta de empleo',
  'contratacion',
  'promocion interna',
];

const NEGATIVE_STEMS = [
  'nombramiento',
  'relacion definitiva',
  'relacion provisional',
  'personas admitidas',
  'personas excluidas',
  'han superado',
  'tribunal calificador',
  'calificacion',
  'adjudicacion de destino',
  'resolucion de recurso',
  'modificacion de la composicion',
  'lista de aprobados',
  'correccion de errores',
  'corrigen errores',
  'se corrige',
  'programa de temas',
  'deja sin efecto',
  'perdida de vigencia',
  'cese',
  'desiert',
  'modificac',
  'acuerdo de la mesa',
  'subvencion',
  'ayuda',
  'beca',
  'premio',
  'convenio',
];

/**
 * ¿Es una oferta de empleo publicada ahora (y no un resultado, una corrección,
 * una subvención o un trámite administrativo)? Es el filtro de la lista.
 */
export function isJobOfferNotice(title) {
  const t = normalize(title);
  if (NEGATIVE_STEMS.some((stem) => t.includes(stem))) return false;
  return OFFER_MARKERS.some((marker) => hasTerm(t, marker));
}

function hasTerm(normalizedText, term) {
  const needle = normalize(term);
  if (!needle) return false;
  return new RegExp(`(^|[^a-z0-9])${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(normalizedText);
}

export function isEmploymentNotice(title, body = '') {
  const t = normalize(title);
  if (NOT_EMPLOYMENT.some((term) => hasTerm(t, term))) return false;
  if (RESULT_MARKERS.some((marker) => hasTerm(t, marker))) return false;
  if (EMPLOYMENT_TERMS.some((term) => hasTerm(t, term))) return true;
  if (!body) return false;
  const b = normalize(body);
  if (NOT_EMPLOYMENT.some((term) => hasTerm(b, term))) return false;
  return (
    (hasTerm(b, 'plazas') || hasTerm(b, 'proceso selectivo') || hasTerm(b, 'pruebas selectivas')) &&
    hasTerm(b, 'presentacion de solicitudes')
  );
}



