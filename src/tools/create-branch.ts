import { callGitHub, getDefaultBranch, parseInput, resolveOwner, type Octokit } from "../github/client.js";
import { createBranchSchema } from "../schemas/index.js";
import type { ToolDefinition } from "./types.js";

export async function createBranch(octokit: Octokit, raw: unknown): Promise<string> {
  const input = parseInput(createBranchSchema, raw);
  const owner = await resolveOwner(octokit, input.owner);
  const from = input.fromBranch ?? (await getDefaultBranch(octokit, owner, input.repo));

  // 1) SHA del último commit de la branch de origen
  const { data: ref } = await callGitHub(
    () => octokit.rest.git.getRef({ owner, repo: input.repo, ref: `heads/${from}` }),
    { owner, repo: input.repo, branch: from, action: "leer la branch de origen" },
  );

  // 2) Nueva referencia apuntando a ese commit
  await callGitHub(
    () =>
      octokit.rest.git.createRef({
        owner,
        repo: input.repo,
        ref: `refs/heads/${input.branch}`,
        sha: ref.object.sha,
      }),
    { owner, repo: `${input.repo}@${input.branch}`, action: "crear la branch" },
  );

  return `✅ Branch "${input.branch}" creada en ${owner}/${input.repo} a partir de "${from}".`;
}

export const createBranchTool: ToolDefinition = {
  name: "create_branch",
  title: "Crear branch",
  description: "Crea una nueva branch en un repositorio a partir de otra (por defecto la principal).",
  schema: createBranchSchema,
  handler: createBranch,
};
