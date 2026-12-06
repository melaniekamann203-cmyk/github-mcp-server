import { callGitHub, parseInput, resolveOwner, type Octokit } from "../github/client.js";
import { createIssueSchema } from "../schemas/index.js";
import type { ToolDefinition } from "./types.js";

export async function createIssue(octokit: Octokit, raw: unknown): Promise<string> {
  const input = parseInput(createIssueSchema, raw);
  const owner = await resolveOwner(octokit, input.owner);

  const { data } = await callGitHub(
    () =>
      octokit.rest.issues.create({
        owner,
        repo: input.repo,
        title: input.title,
        body: input.body,
        labels: input.labels,
      }),
    { owner, repo: input.repo, action: "crear el issue" },
  );

  return `✅ Issue #${data.number} creado en ${owner}/${input.repo}: "${data.title}"\nURL: ${data.html_url}`;
}

export const createIssueTool: ToolDefinition = {
  name: "create_issue",
  title: "Crear issue",
  description: "Abre un nuevo issue en un repositorio con título, descripción (body) y etiquetas opcionales.",
  schema: createIssueSchema,
  handler: createIssue,
};
