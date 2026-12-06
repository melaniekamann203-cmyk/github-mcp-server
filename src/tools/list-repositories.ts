import { callGitHub, parseInput, type Octokit } from "../github/client.js";
import { listRepositoriesSchema } from "../schemas/index.js";
import type { ToolDefinition } from "./types.js";

export async function listRepositories(octokit: Octokit, raw: unknown): Promise<string> {
  const input = parseInput(listRepositoriesSchema, raw);

  const { data } = await callGitHub(
    () =>
      octokit.rest.repos.listForAuthenticatedUser({
        visibility: input.visibility,
        sort: input.sort,
        per_page: input.perPage,
      }),
    { action: "listar los repositorios" },
  );

  if (data.length === 0) return "No se encontraron repositorios con esos filtros.";

  const lines = data.map(
    (r) =>
      `• ${r.full_name} (${r.private ? "privado" : "público"})${r.description ? ` — ${r.description}` : ""}\n  ${r.html_url}`,
  );
  return `📚 ${data.length} repositorio(s):\n${lines.join("\n")}`;
}

export const listRepositoriesTool: ToolDefinition = {
  name: "list_repositories",
  title: "Listar repositorios",
  description: "Lista los repositorios del usuario autenticado, con filtro de visibilidad y orden.",
  schema: listRepositoriesSchema,
  handler: listRepositories,
};
