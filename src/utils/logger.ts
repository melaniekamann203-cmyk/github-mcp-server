/**
 * Logger simple que escribe en STDERR.
 * IMPORTANTE: en un MCP server con transporte stdio, STDOUT se usa para los
 * mensajes JSON-RPC. Si escribimos logs en stdout (console.log) rompemos el protocolo.
 */
type Level = "debug" | "info" | "warn" | "error";

const LEVELS: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

function currentLevel(): number {
  const env = (process.env.LOG_LEVEL ?? "info").toLowerCase() as Level;
  return LEVELS[env] ?? LEVELS.info;
}

/** Oculta tokens de GitHub para no exponer información sensible en los logs. */
export function redact(text: string): string {
  return text
    .replace(/gh[pousr]_[A-Za-z0-9]{20,}/g, "[TOKEN_OCULTO]")
    .replace(/github_pat_[A-Za-z0-9_]{20,}/g, "[TOKEN_OCULTO]");
}

function write(level: Level, message: string, meta?: unknown): void {
  if (LEVELS[level] < currentLevel()) return;
  const extra = meta !== undefined ? ` ${safeStringify(meta)}` : "";
  process.stderr.write(redact(`[${new Date().toISOString()}] [${level.toUpperCase()}] ${message}${extra}`) + "\n");
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export const logger = {
  debug: (msg: string, meta?: unknown) => write("debug", msg, meta),
  info: (msg: string, meta?: unknown) => write("info", msg, meta),
  warn: (msg: string, meta?: unknown) => write("warn", msg, meta),
  error: (msg: string, meta?: unknown) => write("error", msg, meta),
};
