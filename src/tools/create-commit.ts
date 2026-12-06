import { callGitHub, parseInput, resolveOwner, type Octokit } from "../github/client.js";
import { createCommitSchema } from "../schemas/index.js";
import { toAppError } from "../errors/index.js";
import { withRetry } from "../utils/retry.js";
import type { ToolDefinition } from "./types.js";

/**
 * Crea un commit que agrega o modifica UN archivo.
 * Si el archivo ya existe, GitHub exige mandar su "sha" actual, así que primero lo buscamos.
 */
export async function createCommit(octokit: Octokit, raw: unknown): Promise<string> {
  const input = parseInput(createCommitSchema, raw);
  const owner = await resolveOwner(octokit, input.owner);
  const ctx = { owner, repo: input.repo, branch: input.branch, action: "hacer el commit" };

  // 1) ¿El archivo ya existe? (404 = no existe, entonces es un archivo nuevo)
  let sha: string | undefined;
  let existing: unknown;
  try {
    const { data } = await withRetry(() =>
      octokit.rest.repos.getContent({
        owner,
        repo: input.repo,
        path: input.path,
        ref: input.branch,
      }),
    );
    existing = data;
  } catch (error: any) {
    // 404 = el archivo no existe todavía → es un archivo nuevo. Cualquier otro error se informa.
    if (error?.status !== 404) throw toAppError(error, ctx);
  }

  if (existing !== undefined) {
    const file = existing as { type?: string; sha?: string };
    if (Array.isArray(existing) || file.type !== "file") {
      return `⚠️ "${input.path}" es una carpeta, no un archivo. Indicá la ruta de un archivo, ej: ${input.path}/README.md`;
    }
    sha = file.sha;
  }

  // 2) Crear o actualizar el archivo (esto genera el commit)
  const { data } = await callGitHub(
    () =>
      octokit.rest.repos.createOrUpdateFileContents({
        owner,
        repo: input.repo,
        path: input.path,
        message: input.message,
        content: Buffer.from(input.content, "utf8").toString("base64"),
        branch: input.branch,
        sha,
      }),
    ctx,
  );

  const verb = sha ? "modificado" : "agregado";
  return [
    `✅ Commit creado en ${owner}/${input.repo}${input.branch ? ` (branch ${input.branch})` : ""}`,
    `Archivo ${verb}: ${input.path}`,
    `Mensaje: "${input.message}"`,
    `SHA: ${data.commit.sha?.slice(0, 7)}`,
    data.commit.html_url ? `URL: ${data.commit.html_url}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

export const createCommitTool: ToolDefinition = {
  name: "create_commit",
  title: "Crear commit",
  description:
    "Hace un commit agregando o modificando un archivo de texto en un repositorio. Si el archivo existe se reemplaza su contenido.",
  schema: createCommitSchema,
  handler: createCommit,
};
