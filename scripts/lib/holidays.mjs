/**
 * Festivos que cuentan para un plazo administrativo en Canarias.
 *
 * Solo se incluyen años verificados contra la fuente oficial. Si un plazo cae
 * en un año que no está aquí, el cálculo vuelve a "solo fines de semana" y la
 * app lo marca como estimado: es preferible un aviso a una fecha inventada.
 *
 * Fuentes:
 * - 2026: Resolución de 17/10/2025, de la Dirección General de Trabajo
 *   (BOE-A-2025-21667, BOE núm. 259 de 28/10/2025) y Decreto 61/2025, de 28 de
 *   abril (BOC núm. 88 de 5/5/2025). Calendario de días inhábiles de la sede
 *   del Gobierno de Canarias, consultado el 2026-11-19.
 * - 2027: Resolución de 8/10/2026 (BOE-A-2026-21254, BOE núm. 254 de
 *   13/10/2026) y Decreto 115/2026, de 29 de junio (BOC núm. 133 de 3/7/2026).
 *
 * Ojo: en Canarias el 6 de diciembre de 2026 NO es festivo; el descanso se
 * trasladó al 30 de mayo (Día de Canarias). Por eso la lista se escribe fecha a
 * fecha en lugar de derivarse de una regla.
 */

import { addDays } from './text.mjs';

/** Festivos comunes a toda Canarias. */
const CANARIAS = {
  2026: [
    '2026-01-01', // Año Nuevo
    '2026-01-06', // Epifanía del Señor
    '2026-04-02', // Jueves Santo
    '2026-04-03', // Viernes Santo
    '2026-05-01', // Fiesta del Trabajo
    '2026-05-30', // Día de Canarias
    '2026-08-15', // Asunción de la Virgen
    '2026-10-12', // Fiesta Nacional de España
    '2026-11-02', // Todos los Santos (trasladado del domingo 1)
    '2026-12-08', // Inmaculada Concepción
    '2026-12-25', // Natividad del Señor
  ],
  2027: [
    '2027-01-01',
    '2027-01-06',
    '2027-03-25', // Jueves Santo
    '2027-03-26', // Viernes Santo
    '2027-05-01',
    '2027-08-16', // Lunes siguiente a la Asunción (el 15 cae en domingo)
    '2027-10-12',
    '2027-11-01',
    '2027-12-06',
    '2027-12-08',
    '2027-12-25',
  ],
};

/**
 * Fiestas de ámbito insular. Solo Tenerife es relevante para esta app; el
 * resto se documenta para no perder el dato si algún día se añade otro cabildo.
 */
const ISLAS = {
  tenerife: {
    2026: ['2026-02-02'], // Virgen de la Candelaria
    2027: ['2027-02-02'],
  },
};

export const HOLIDAY_YEARS = Object.keys(CANARIAS).map(Number);

/**
 * Conjunto de días inhábiles para un año y una isla, o null si ese año no está
 * verificado. `null` no significa "no hay festivos": significa "no lo sé".
 */
export function holidaySet(year, island = 'tenerife') {
  const base = CANARIAS[year];
  if (!base) return null;
  const extra = ISLAS[island]?.[year] ?? [];
  return new Set([...base, ...extra]);
}

/** Une los conjuntos de los años que puede abarcar un plazo. */
export function holidaySetForRange(fromIso, toIso, island = 'tenerife') {
  const fromYear = Number(String(fromIso).slice(0, 4));
  const toYear = Number(String(toIso).slice(0, 4));
  const sets = [];
  for (let year = fromYear; year <= toYear; year += 1) {
    const set = holidaySet(year, island);
    if (!set) return null; // falta un año: mejor no prometer precisión
    sets.push(set);
  }
  if (!sets.length) return null;
  return new Set(sets.flatMap((set) => [...set]));
}

export function isHoliday(iso, holidays) {
  return Boolean(holidays && holidays.has(iso));
}

const rangeCache = new Map();

/**
 * Festivos aplicables a un plazo que empieza en `publishedAt`. Devuelve null si
 * el año no está verificado, y entonces el cálculo se queda en "solo fines de
 * semana" (marcado como estimado en la app).
 */
export function holidaysForPublication(publishedAt, island = 'tenerife') {
  if (!publishedAt) return null;
  const key = `${publishedAt}|${island}`;
  if (rangeCache.has(key)) return rangeCache.get(key);
  const value = holidaySetForRange(publishedAt, addDays(publishedAt, 200), island);
  rangeCache.set(key, value);
  return value;
}
