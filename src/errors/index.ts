import { ZodError } from "zod";

/**
 * Tipos de error que distingue el server.
 * Cada uno termina en un mensaje en lenguaje natural que el LLM puede comunicar al usuario.
 */
export type ErrorType =
  | "ValidationError"
  | "GitHubAPIError"
  | "AuthenticationError"
  | "NetworkError";

export class AppError extends Error {
  readonly type: ErrorType;
  readonly status?: number;

  constructor(message: string, type: ErrorType, status?: number) {
    super(message);
    this.name = type;
    this.type = type;
    this.status = status;
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(message, "ValidationError", 400);
  }
}

export class GitHubAPIError extends AppError {
  constructor(message: string, status?: number) {
    super(message, "GitHubAPIError", status);
  }
}

export class AuthenticationError extends AppError {
  constructor(
    message = "No se pudo autenticar con GitHub. Revisá que el GITHUB_TOKEN sea válido, no esté vencido y tenga los scopes necesarios (repo, user, admin:org).",
  ) {
    super(message, "AuthenticationError", 401);
  }
}

export class NetworkError extends AppError {
  constructor(
    message = "No se pudo conectar con GitHub. Verificá tu conexión a internet e intentá de nuevo en unos segundos.",
  ) {
    super(message, "NetworkError");
  }
}

/** Contexto opcional para armar mensajes más claros (qué repo, qué issue, etc.). */
export interface ErrorContext {
  owner?: string;
  repo?: string;
  issueNumber?: number;
  branch?: string;
  /** Descripción corta de la acción, ej: "crear el issue" */
  action?: string;
}

const NETWORK_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ENOTFOUND",
  "ETIMEDOUT",
  "EAI_AGAIN",
  "UND_ERR_CONNECT_TIMEOUT",
]);

/** Convierte los errores de Zod en un mensaje legible. */
export function formatZodError(error: ZodError): string {
  const details = error.issues
    .map((issue) => {
      const field = issue.path.length > 0 ? issue.path.join(".") : "entrada";
      return `• ${field}: ${issue.message}`;
    })
    .join("\n");
  return `Los datos enviados no son válidos:\n${details}`;
}

function getHeader(error: any, name: string): string | undefined {
  return error?.response?.headers?.[name] ?? error?.headers?.[name];
}

export function isRateLimitError(error: unknown): boolean {
  const e = error as any;
  if (e?.status === 429) return true;
  if (e?.status === 403) {
    const remaining = getHeader(e, "x-ratelimit-remaining");
    const msg = String(e?.message ?? "").toLowerCase();
    return remaining === "0" || msg.includes("rate limit");
  }
  return false;
}

export function isNetworkError(error: unknown): boolean {
  const e = error as any;
  const code = e?.code ?? e?.cause?.code;
  if (code && NETWORK_CODES.has(code)) return true;
  const msg = String(e?.message ?? "").toLowerCase();
  // Octokit envuelve las fallas de red como RequestError con status 500 y "fetch failed"
  return msg.includes("fetch failed") || msg.includes("network");
}

/**
 * Transforma cualquier error (Octokit, Zod, red, etc.) en un AppError
 * con un mensaje en lenguaje natural.
 */
export function toAppError(error: unknown, ctx: ErrorContext = {}): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) return new ValidationError(formatZodError(error));

  const e = error as any;

  if (isNetworkError(e)) return new NetworkError();

  const status: number | undefined = typeof e?.status === "number" ? e.status : undefined;
  const repoName = ctx.repo ? (ctx.owner ? `${ctx.owner}/${ctx.repo}` : ctx.repo) : undefined;
  const action = ctx.action ?? "completar la operación";

  if (isRateLimitError(e)) {
    const reset = getHeader(e, "x-ratelimit-reset");
    const when = reset
      ? ` Se libera a las ${new Date(Number(reset) * 1000).toLocaleTimeString("es-AR")}.`
      : "";
    return new GitHubAPIError(
      `Se alcanzó el límite de pedidos a la API de GitHub.${when} Esperá un momento e intentá de nuevo.`,
      status,
    );
  }

  switch (status) {
    case 401:
      return new AuthenticationError();
    case 403:
      return new GitHubAPIError(
        `No tenés permisos para ${action}${repoName ? ` en ${repoName}` : ""}. Revisá los scopes del token y que tengas acceso al repositorio.`,
        403,
      );
    case 404:
      if (ctx.issueNumber && repoName) {
        return new GitHubAPIError(
          `El issue #${ctx.issueNumber} no fue encontrado en ${repoName}. Verifica el número e intenta de nuevo.`,
          404,
        );
      }
      if (ctx.branch && repoName) {
        return new GitHubAPIError(
          `La branch "${ctx.branch}" no fue encontrada en ${repoName}. Verifica el nombre e intenta de nuevo.`,
          404,
        );
      }
      return new GitHubAPIError(
        repoName
          ? `El repositorio ${repoName} no fue encontrado. Verifica el nombre e intenta de nuevo.`
          : "El recurso solicitado no fue encontrado en GitHub. Verifica los datos e intenta de nuevo.",
        404,
      );
    case 409:
      return new GitHubAPIError(
        `Hubo un conflicto al ${action}. Puede que el repositorio esté vacío o que el archivo haya cambiado. Intentá de nuevo.`,
        409,
      );
    case 422: {
      const detail = Array.isArray(e?.response?.data?.errors)
        ? e.response.data.errors.map((x: any) => x?.message ?? x?.code).filter(Boolean).join(", ")
        : "";
      if (detail.toLowerCase().includes("already exists")) {
        return new GitHubAPIError(
          `Ya existe ${repoName ? `"${repoName}"` : "un recurso con ese nombre"}. Elegí otro nombre e intentá de nuevo.`,
          422,
        );
      }
      return new GitHubAPIError(
        `GitHub rechazó los datos para ${action}${detail ? `: ${detail}` : ""}. Revisá los parámetros.`,
        422,
      );
    }
    default:
      if (status && status >= 500) {
        return new GitHubAPIError(
          "GitHub está teniendo problemas en este momento. Intentá de nuevo en unos minutos.",
          status,
        );
      }
      return new GitHubAPIError(
        `Ocurrió un error inesperado al ${action}. Intentá de nuevo.`,
        status,
      );
  }
}
