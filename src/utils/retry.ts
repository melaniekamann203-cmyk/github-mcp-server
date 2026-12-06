import { isNetworkError, isRateLimitError } from "../errors/index.js";
import { logger } from "./logger.js";

export interface RetryOptions {
  /** Cantidad máxima de reintentos (sin contar el primer intento). */
  retries?: number;
  /** Demora base en ms para el backoff exponencial. */
  baseDelayMs?: number;
  /** Demora máxima en ms entre intentos. */
  maxDelayMs?: number;
  /** Inyectable para tests. */
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Solo reintentamos errores temporales: rate limit, red caída o 502/503/504. */
export function isRetryable(error: unknown): boolean {
  const status = (error as any)?.status;
  if (isRateLimitError(error)) return true;
  if (isNetworkError(error)) return true;
  return status === 502 || status === 503 || status === 504;
}

function retryAfterMs(error: unknown): number | undefined {
  const headers = (error as any)?.response?.headers ?? {};
  const retryAfter = headers["retry-after"];
  if (retryAfter && !Number.isNaN(Number(retryAfter))) return Number(retryAfter) * 1000;
  return undefined;
}

/**
 * Ejecuta `fn` y la reintenta con backoff exponencial si falla por un error temporal.
 * Los errores definitivos (404, 401, 422...) se lanzan de inmediato.
 */
export async function withRetry<T>(fn: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const { retries = 3, baseDelayMs = 500, maxDelayMs = 10_000, sleep = defaultSleep } = options;

  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      return await fn();
    } catch (error) {
      if (attempt >= retries || !isRetryable(error)) throw error;
      const delay = Math.min(retryAfterMs(error) ?? baseDelayMs * 2 ** attempt, maxDelayMs);
      attempt++;
      logger.warn(`Error temporal de GitHub, reintento ${attempt}/${retries} en ${delay}ms`, {
        status: (error as any)?.status,
      });
      await sleep(delay);
    }
  }
}
