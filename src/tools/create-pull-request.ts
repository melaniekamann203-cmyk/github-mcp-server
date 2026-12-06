import { callGitHub, getDefaultBranch, parseInput, resolveOwner, type Octokit } from "../github/client.js";
import { createPullRequestSchema } from "../schemas/index.js";
import type { ToolDefinition } from "./types.js";

export async function createPullRequest(octokit: Octokit, raw: unknown): Promise<string> {
  const input = parseInput(createPullRequestSchema, raw);
  const owner = await resolveOwner(octokit, input.owner);
  const base = input.base ?? (await getDefaultBranch(octokit, owner, input.repo));

  if (base === input.head) {
    return `⚠️ La branch de origen y la de destino son la misma ("${base}"). Elegí branches distintas.`;
  }

  const { data } = await callGitHub(
    () =>
      octokit.rest.pulls.create({
        owner,
        repo: input.repo,
        title: input.title,
        head: input.head,
        base,
        body: input.body,
      }),
    { owner, repo: input.repo, action: "crear el pull request" },
  );

  return `✅ Pull request #${data.number} creado: "${data.title}" (${input.head} → ${base})\nURL: ${data.html_url}`;
}

export const createPullRequestTool: ToolDefinition = {
  name: "create_pull_request",
  title: "Crear pull request",
  description: "Crea un pull request entre dos branches de un repositorio.",
  schema: createPullRequestSchema,
  handler: createPullRequest,
};
