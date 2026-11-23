export type SourceId = 'boe' | 'boc' | 'cabildo' | 'bop' | 'emplea' | 'remotive' | 'wwr' | 'tecnoempleo' | 'manual';

export type Scope = 'estado' | 'canarias' | 'tenerife' | 'local-canarias' | 'remoto' | 'otra';

/** Empleo público (boletín, convocatoria) o privado (tablón, portal de empresa). */
export type OfferKind = 'publica' | 'privada' | null;

/** Dónde se desempeña el puesto, cuando el anuncio lo dice. */
export type WorkMode = 'presencial' | 'remoto' | 'hibrido' | null;

export type ITLevel = 'confirmado' | 'probable' | 'posible';

export type DeadlineStatus = 'abierta' | 'abierta-portal' | 'sin-plazo' | 'cerrada';

export type AccessKind =
  | 'libre'
  | 'oposicion'
  | 'concurso-oposicion'
  | 'concurso'
  | 'promocion-interna'
  | 'libre-designacion'
  | null;

export interface ITReason {
  term: string;
  family: string;
  where: 'titulo' | 'texto' | 'plaza';
  weight: number;
}

export interface ITAssessment {
  level: ITLevel;
  families: string[];
  reasons: ITReason[];
  score: number;
  plazaNames: string[];
}

export interface Offer {
  id: string;
  source: SourceId;
  officialId: string;
  title: string;
  organism: string;
  scope: Scope;
  place: string | null;
  publishedAt: string | null;
  firstSeenAt?: string;
  bulletin: string;
  section: string;
  url: string;
  pdfUrl: string | null;
  plazas: number | null;
  access: AccessKind;
  grupo: string | null;
  titulacion: string[];
  deadline: string | null;
  deadlineBasis: 'texto' | 'calculado' | 'estimado' | 'desconocido';
  deadlineQuote: string | null;
  deadlineDays: number | null;
  deadlineStatus: DeadlineStatus;
  it: ITAssessment;
  excerpt: string;
  hasFullText: boolean;
  openByPortal?: boolean;
  kind?: OfferKind;
  workMode?: WorkMode;
}

export interface CorpusItem {
  id: string;
  source: SourceId;
  officialId: string;
  title: string;
  organism: string;
  scope: Scope;
  place: string | null;
  publishedAt: string | null;
  firstSeenAt: string | null;
  section: string | null;
  url: string;
}

export interface OffersPayload {
  generatedAt: string;
  window: { days: number; from: string; to: string };
  counts: {
    offers: number;
    corpus: number;
    bySource: Partial<Record<SourceId, number>>;
    open: number;
  };
  offers: Offer[];
}

export interface SourceMeta {
  id: SourceId;
  label: string;
  longLabel: string;
  url: string;
  api: string;
  scope: string;
  what: string;
  method: string;
  caveat: string;
}

export interface ManualSource {
  label: string;
  url: string;
  what: string;
  whyNotIndexed: string;
}

export interface SourceRunStats {
  ok: boolean;
  ms?: number;
  items?: number;
  offers?: number;
  textFetched?: number;
  bulletins?: number;
  days?: number;
  errors?: string[] | string;
  error?: string;
}

export interface SourcesPayload {
  generatedAt: string;
  sources: SourceMeta[];
  manualSources: ManualSource[];
  report: {
    generatedAt: string;
    window: { days: number; from: string; to: string };
    sources: Record<string, SourceRunStats>;
    errors: string[];
  };
  cache?: { hits: number; misses: number };
}
