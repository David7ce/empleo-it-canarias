import type { AccessKind, ITLevel, Offer, SourceId } from './types';

export const SOURCE_LABELS: Record<SourceId, string> = {
  boe: 'BOE',
  boc: 'BOC',
  cabildo: 'Cabildo Tenerife',
  bop: 'BOP Tenerife',
  emplea: 'Cabildo Emplea',
  remotive: 'Remoto',
  wwr: 'WWR',
  tecnoempleo: 'Tecnoempleo',
  manual: 'A mano',
};

export const SOURCE_COLORS: Record<SourceId, string> = {
  boe: 'var(--src-boe)',
  boc: 'var(--src-boc)',
  cabildo: 'var(--src-cabildo)',
  bop: 'var(--src-bop)',
  emplea: 'var(--src-emplea)',
  remotive: 'var(--src-remotive)',
  wwr: 'var(--src-wwr)',
  tecnoempleo: 'var(--src-tecnoempleo)',
  manual: 'var(--src-manual)',
};

export const WORK_MODE_LABELS: Record<'presencial' | 'remoto' | 'hibrido', string> = {
  presencial: 'Presencial',
  remoto: 'Remoto',
  hibrido: 'Híbrido',
};

export const FAMILY_LABELS: Record<string, string> = {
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

export const LEVEL_LABELS: Record<ITLevel, string> = {
  confirmado: 'TIC claro',
  probable: 'TIC probable',
  posible: 'Posible relación',
};

export const LEVEL_HELP: Record<ITLevel, string> = {
  confirmado: 'El título o el nombre de la plaza nombra explícitamente una materia TIC.',
  probable: 'El título o el nombre de la plaza contiene un término TIC inequívoco.',
  posible: 'No se nombra la plaza; los indicios TIC aparecen en el texto de la convocatoria.',
};

export const ACCESS_LABELS: Record<string, string> = {
  libre: 'Acceso libre',
  oposicion: 'Oposición',
  'concurso-oposicion': 'Concurso-oposición',
  concurso: 'Concurso',
  'promocion-interna': 'Promoción interna',
  'libre-designacion': 'Libre designación',
};

export function accessLabel(access: AccessKind): string | null {
  if (!access) return null;
  return ACCESS_LABELS[access] ?? access;
}

export const SCOPE_LABELS: Record<string, string> = {
  estado: 'Administración del Estado',
  canarias: 'Canarias',
  'local-canarias': 'Administración local canaria',
  tenerife: 'Tenerife',
  remoto: 'Remoto (desde Canarias)',
  otra: 'Otra administración',
};

export const SCOPE_ORDER: Record<string, number> = {
  tenerife: 0,
  canarias: 1,
  'local-canarias': 2,
  estado: 3,
  otra: 4,
};

const CANARIAS_SCOPES = new Set(['tenerife', 'canarias', 'local-canarias']);

export function isCanariasScope(offer: Offer): boolean {
  return CANARIAS_SCOPES.has(offer.scope);
}

/** Etiqueta corta y humana del ámbito. */
export function scopeLabel(place: string | null, source: SourceId): string {
  if (source === 'cabildo') return 'Tenerife';
  if (place && /tenerife/i.test(place)) return 'Tenerife';
  if (place && /palmas/i.test(place)) return 'Gran Canaria';
  return place ?? 'Canarias';
}

export function daysLeft(offer: Offer, today: Date = new Date()): number | null {
  if (!offer.deadline) return null;
  const end = Date.parse(`${offer.deadline}T00:00:00Z`);
  const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((end - start) / 86400000);
}

export type Urgency = 'cerrada' | 'urgente' | 'pronto' | 'abierta' | 'sin-plazo' | 'abierta-portal';

export function urgencyOf(offer: Offer, today: Date = new Date()): Urgency {
  const left = daysLeft(offer, today);
  if (left == null) {
    return offer.openByPortal ? 'abierta-portal' : 'sin-plazo';
  }
  if (left < 0) return 'cerrada';
  if (left <= 3) return 'urgente';
  if (left <= 10) return 'pronto';
  return 'abierta';
}

export const URGENCY_LABELS: Record<Urgency, string> = {
  cerrada: 'Plazo cerrado',
  urgente: 'Cierra en 3 días o menos',
  pronto: 'Cierra pronto',
  abierta: 'Plazo abierto',
  'sin-plazo': 'Sin plazo publicado',
  'abierta-portal': 'Abierta en el portal',
};

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "hoy", "ayer", "hace 4 días". */
export function relativeDay(iso: string | null | undefined, today: Date = new Date()): string {
  if (!iso) return '—';
  const then = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  const now = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const diff = Math.round((now - then) / 86400000);
  if (diff <= 0) return 'hoy';
  if (diff === 1) return 'ayer';
  if (diff < 7) return `hace ${diff} días`;
  return formatDate(iso);
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function dataFreshness(generatedAt: string): { days: number; stale: boolean; label: string } {
  const diff = Math.max(0, Math.round((Date.now() - Date.parse(generatedAt)) / 86400000));
  const stale = diff >= 3;
  const label = diff === 0 ? 'actualizado hoy' : diff === 1 ? 'actualizado ayer' : `actualizado hace ${diff} días`;
  return { days: diff, stale, label };
}
