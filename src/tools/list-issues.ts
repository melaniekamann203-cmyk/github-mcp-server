import { callGitHub, parseInput, resolveOwner, type Octokit } from "../github/client.js";
import { listIssuesSchema } from "../schemas/index.js";
import type { ToolDefinition } from "./types.js";

export async function listIssues(octokit: Octokit, raw: unknown): Promise<string> {
  const input = parseInput(listIssuesSchema, raw);
  const owner = await resolveOwner(octokit, input.owner);

  const { data } = await callGitHub(
    () =>
      octokit.rest.issues.listForRepo({
        owner,
        repo: input.repo,
        state: "open",
        per_page: input.perPage,
      }),
    { owner, repo: input.repo, action: "listar los issues" },
  );

  // La API de issues también devuelve pull requests: los filtramos.
  const issues = data.filter((i) => !i.pull_request);

  if (issues.length === 0) return `🎉 No hay issues abiertos en ${owner}/${input.repo}.`;

  const lines = issues.map((i) => {
    const labels = i.labels
      .map((l) => (typeof l === "string" ? l : l.name))
      .filter(Boolean)
      .join(", ");
    return `• #${i.number} ${i.title}${labels ? ` [${labels}]` : ""}\n  ${i.html_url}`;
  });
  return `📝 ${issues.length} issue(s) abierto(s) en ${owner}/${input.repo}:\n${lines.join("\n")}`;
}

export const listIssuesTool: ToolDefinition = {
  name: "list_issues",
  title: "Listar issues abiertos",
  description: "Lista los issues abiertos de un repositorio específico (sin incluir pull requests).",
  schema: listIssuesSchema,
  handler: listIssues,
};
