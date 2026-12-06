import { callGitHub, parseInput, resolveOwner, type Octokit } from "../github/client.js";
import { closeIssueSchema } from "../schemas/index.js";
import type { ToolDefinition } from "./types.js";

export async function closeIssue(octokit: Octokit, raw: unknown): Promise<string> {
  const input = parseInput(closeIssueSchema, raw);
  const owner = await resolveOwner(octokit, input.owner);
  const ctx = { owner, repo: input.repo, issueNumber: input.issueNumber, action: "cerrar el issue" };

  if (input.comment) {
    await callGitHub(
      () =>
        octokit.rest.issues.createComment({
          owner,
          repo: input.repo,
          issue_number: input.issueNumber,
          body: input.comment!,
        }),
      ctx,
    );
  }

  const { data } = await callGitHub(
    () =>
      octokit.rest.issues.update({
        owner,
        repo: input.repo,
        issue_number: input.issueNumber,
        state: "closed",
      }),
    ctx,
  );

  return `✅ Issue #${data.number} "${data.title}" cerrado en ${owner}/${input.repo}.${input.comment ? " Se agregó el comentario." : ""}\nURL: ${data.html_url}`;
}

export const closeIssueTool: ToolDefinition = {
  name: "close_issue",
  title: "Cerrar issue",
  description: "Cierra un issue específico de un repositorio, opcionalmente dejando un comentario.",
  schema: closeIssueSchema,
  handler: closeIssue,
};
