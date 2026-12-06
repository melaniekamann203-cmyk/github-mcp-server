import { describe, expect, it } from "vitest";
import {
  closeIssueSchema,
  createCommitSchema,
  createIssueSchema,
  createRepositorySchema,
  listRepositoriesSchema,
} from "../src/schemas/index.js";

describe("Schemas de Zod", () => {
  it("acepta un nombre de repositorio válido y aplica valores por defecto", () => {
    const result = createRepositorySchema.parse({ name: "mi-proyecto-mcp" });
    expect(result).toEqual({ name: "mi-proyecto-mcp", private: false, autoInit: true });
  });

  it("rechaza nombres de repositorio con menos de 3 caracteres", () => {
    const result = createRepositorySchema.safeParse({ name: "ab" });
    expect(result.success).toBe(false);
  });

  it("rechaza nombres de repositorio con espacios o caracteres especiales", () => {
    expect(createRepositorySchema.safeParse({ name: "mi proyecto" }).success).toBe(false);
    expect(createRepositorySchema.safeParse({ name: "proyecto!" }).success).toBe(false);
  });

  it("rechaza nombres de repositorio de más de 100 caracteres", () => {
    expect(createRepositorySchema.safeParse({ name: "a".repeat(101) }).success).toBe(false);
  });

  it("exige título en create_issue", () => {
    const result = createIssueSchema.safeParse({ repo: "mi-repo", title: "   " });
    expect(result.success).toBe(false);
  });

  it("rechaza rutas con '..' en create_commit", () => {
    const result = createCommitSchema.safeParse({
      repo: "mi-repo",
      path: "../secreto.txt",
      content: "hola",
      message: "test",
    });
    expect(result.success).toBe(false);
  });

  it("limita perPage entre 1 y 100", () => {
    expect(listRepositoriesSchema.safeParse({ perPage: 0 }).success).toBe(false);
    expect(listRepositoriesSchema.safeParse({ perPage: 101 }).success).toBe(false);
    expect(listRepositoriesSchema.parse({}).perPage).toBe(30);
  });

  it("exige un número de issue entero y positivo", () => {
    expect(closeIssueSchema.safeParse({ repo: "mi-repo", issueNumber: -1 }).success).toBe(false);
    expect(closeIssueSchema.safeParse({ repo: "mi-repo", issueNumber: 1.5 }).success).toBe(false);
    expect(closeIssueSchema.safeParse({ repo: "mi-repo", issueNumber: 7 }).success).toBe(true);
  });
});
