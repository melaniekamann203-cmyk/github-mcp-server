import { callGitHub, parseInput, type Octokit } from "../github/client.js";
import { createRepositorySchema } from "../schemas/index.js";
import type { ToolDefinition } from "./types.js";

export async function createRepository(octokit: Octokit, raw: unknown): Promise<string> {
  const input = parseInput(createRepositorySchema, raw);

  const { data } = await callGitHub(
    () =>
      octokit.rest.repos.createForAuthenticatedUser({
        name: input.name,
        description: input.description,
        private: input.private,
        auto_init: input.autoInit,
      }),
    { repo: input.name, action: "crear el repositorio" },
  );

  return [
    `✅ Repositorio creado: ${data.full_name}`,
    `Visibilidad: ${data.private ? "privado" : "público"}`,
    data.description ? `Descripción: ${data.description}` : null,
    `URL: ${data.html_url}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export const createRepositoryTool: ToolDefinition = {
  name: "create_repository",
  title: "Crear repositorio",
  description:
    "Crea un nuevo repositorio en la cuenta de GitHub del usuario autenticado, con nombre, descripción y visibilidad.",
  schema: createRepositorySchema,
  handler: createRepository,
};
