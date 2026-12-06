import { Octokit } from "@octokit/rest";
import type { ZodTypeAny, z } from "zod";
import { ValidationError, formatZodError, toAppError, type ErrorContext } from "../errors/index.js";
import { withRetry } from "../utils/retry.js";

export type { Octokit };

/** Crea el cliente oficial de GitHub. */
export function createOctokit(token: string): Octokit {
  return new Octokit({
    auth: token,
    userAgent: "github-mcp-server/1.0.0",
  });
}

/** Valida la entrada con Zod y lanza un ValidationError legible si falla. */
export function parseInput<S extends ZodTypeAny>(schema: S, raw: unknown): z.output<S> {
  const result = schema.safeParse(raw ?? {});
  if (!result.success) throw new ValidationError(formatZodError(result.error));
  return result.data;
}

/**
 * Llama a la API de GitHub con reintentos y convierte cualquier error
 * en un mensaje en lenguaje natural.
 */
export async function callGitHub<T>(fn: () => Promise<T>, ctx: ErrorContext = {}): Promise<T> {
  try {
    return await withRetry(fn);
  } catch (error) {
    throw toAppError(error, ctx);
  }
}

/** Si no se indicó owner, usamos el usuario dueño del token. */
export async function resolveOwner(octokit: Octokit, owner?: string): Promise<string> {
  if (owner) return owner;
  const { data } = await callGitHub(() => octokit.rest.users.getAuthenticated(), {
    action: "obtener el usuario autenticado",
  });
  return data.login;
}

/** Devuelve la branch principal del repo (main, master, etc.). */
export async function getDefaultBranch(octokit: Octokit, owner: string, repo: string): Promise<string> {
  const { data } = await callGitHub(() => octokit.rest.repos.get({ owner, repo }), {
    owner,
    repo,
    action: "leer el repositorio",
  });
  return data.default_branch;
}
