import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const USER_AGENT =
  'empleo-it-canarias/0.1 (+https://github.com/David7ce; verificador de convocatorias públicas; contacto: uso personal)';

export class HttpError extends Error {
  constructor(url, status) {
    super(`HTTP ${status} en ${url}`);
    this.url = url;
    this.status = status;
  }
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * GET con reintentos y un User-Agent identificable.
 * Los 404 NO se reintentan: en el BOE significan "ese día no hubo boletín".
 */
export async function get(url, { timeoutMs = 30000, retries = 2, headers = {}, accept = 'text/html', charset = null } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': USER_AGENT, accept, ...headers },
        signal: controller.signal,
        redirect: 'follow',
      });
      const body = await decodeBody(res, charset);
      if (!res.ok) {
        if (res.status === 404 || res.status === 403 || res.status === 410) {
          throw new HttpError(url, res.status);
        }
        throw new Error(`HTTP ${res.status}`);
      }
      return { body, status: res.status, finalUrl: res.url };
    } catch (error) {
      lastError = error;
      if (error instanceof HttpError) throw error;
      if (attempt < retries) await sleep(600 * (attempt + 1));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError ?? new Error(`Fallo de red en ${url}`);
}

/**
 * Decodifica según la cabecera, el `<meta charset>` o el parámetro. El BOP de
 * Santa Cruz sirve ISO-8859-1 con un `<meta>` que lo declara y sin cabecera,
 * así que leerlo como UTF-8 convierte cada acento en basura.
 */
async function decodeBody(res, charset) {
  const buffer = Buffer.from(await res.arrayBuffer());
  let encoding = charset;
  if (!encoding) {
    const fromHeader = (res.headers.get('content-type') || '').match(/charset=([\w-]+)/i);
    if (fromHeader) encoding = fromHeader[1];
  }
  if (!encoding) {
    const head = buffer.subarray(0, 4096).toString('latin1');
    const fromMeta = head.match(/charset\s*=\s*["']?([\w-]+)/i);
    if (fromMeta) encoding = fromMeta[1];
  }
  const normalized = String(encoding || 'utf-8').toLowerCase();
  if (normalized === 'utf-8' || normalized === 'utf8') return buffer.toString('utf8');
  try {
    return new TextDecoder(normalized).decode(buffer);
  } catch {
    return buffer.toString('utf8');
  }
}

export async function getJson(url, options) {
  const { body } = await get(url, { ...options, accept: 'application/json' });
  return JSON.parse(body);
}

/**
 * Caché en disco (una entrada por URL) para no volver a pedir el mismo
 * documento en cada ejecución. No caduca sola: `refresh` fuerza la descarga.
 */
export function createCache(dir, { enabled = true, refresh = false } = {}) {
  const memo = new Map();
  const stats = { hits: 0, misses: 0 };

  async function pathFor(url) {
    const hash = createHash('sha1').update(url).digest('hex').slice(0, 20);
    return { file: join(dir, `${hash}.json`), hash };
  }

  return {
    stats,
    async get(url, fetcher) {
      if (!enabled) return fetcher();
      const { file } = await pathFor(url);
      if (!refresh && memo.has(url)) {
        stats.hits += 1;
        return memo.get(url).body;
      }
      if (!refresh) {
        try {
          const raw = JSON.parse(await readFile(file, 'utf8'));
          if (raw && raw.url === url && typeof raw.body === 'string') {
            memo.set(url, raw);
            stats.hits += 1;
            return raw.body;
          }
        } catch {
          /* sin caché: se descarga */
        }
      }
      const body = await fetcher();
      stats.misses += 1;
      memo.set(url, { url, fetchedAt: new Date().toISOString(), body });
      await mkdir(dir, { recursive: true });
      await writeFile(file, JSON.stringify({ url, fetchedAt: new Date().toISOString(), body }), 'utf8');
      return body;
    },
  };
}
