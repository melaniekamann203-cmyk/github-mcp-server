import type { AnyZodObject } from "zod";
import type { Octokit } from "../github/client.js";

/** Forma común de todos los tools: así el index los registra en un loop. */
export interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  schema: AnyZodObject;
  handler: (octokit: Octokit, input: unknown) => Promise<string>;
}
