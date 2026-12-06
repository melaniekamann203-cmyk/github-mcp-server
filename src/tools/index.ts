import { closeIssueTool } from "./close-issue.js";
import { createBranchTool } from "./create-branch.js";
import { createCommitTool } from "./create-commit.js";
import { createIssueTool } from "./create-issue.js";
import { createPullRequestTool } from "./create-pull-request.js";
import { createRepositoryTool } from "./create-repository.js";
import { listIssuesTool } from "./list-issues.js";
import { listRepositoriesTool } from "./list-repositories.js";
import type { ToolDefinition } from "./types.js";

/** Tools obligatorios (5) + extra credit (3). */
export const tools: ToolDefinition[] = [
  createRepositoryTool,
  createIssueTool,
  listRepositoriesTool,
  createCommitTool,
  listIssuesTool,
  // Extra credit
  createBranchTool,
  closeIssueTool,
  createPullRequestTool,
];

export type { ToolDefinition };
