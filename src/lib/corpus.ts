import type { CorpusItem } from './types';

export interface CorpusPayload {
  generatedAt: string;
  window: { days: number; from: string; to: string };
  count: number;
  /** Nombres de columna; si falta, `items` ya viene como objetos. */
  fields?: string[];
  items: CorpusItem[] | unknown[][];
}

/**
 * El corpus se publica como filas para que pese la mitad. Aquí se vuelve a
 * objetos; se acepta también el formato antiguo (array de objetos).
 */
export function decodeCorpus(payload: CorpusPayload): CorpusItem[] {
  if (!Array.isArray(payload.fields)) return payload.items as CorpusItem[];
  const fields = payload.fields;
  return (payload.items as unknown[][]).map((row) => {
    const item: Record<string, unknown> = {};
    fields.forEach((field, index) => {
      item[field] = row[index] ?? null;
    });
    return item as unknown as CorpusItem;
  });
}
