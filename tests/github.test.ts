import { describe, expect, it, vi } from "vitest";
import type { Octokit } from "@octokit/rest";
import { AuthenticationError, GitHubAPIError, ValidationError } from "../src/errors/index.js";
import { createRepository } from "../src/tools/create-repository.js";
import { createIssue } from "../src/tools/create-issue.js";
import { listRepositories } from "../src/tools/list-repositories.js";
import { createCommit } from "../src/tools/create-commit.js";
import { listIssues } from "../src/tools/list-issues.js";
import { closeIssue } from "../src/tools/close-issue.js";

/**
 * Octokit mockeado: solo definimos los métodos que usa cada test.
 * Así los tests no tocan la API real ni necesitan token.
 */
function mockOctokit(overrides: Record<string, Record<string, unknown>> = {}): Octokit {
  return {
    rest: {
      users: { getAuthenticated: vi.fn().mockResolvedValue({ data: { login: "melanie" } }) },
      ...overrides,
    },
  } as unknown as Octokit;
}

const httpError = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status, response: { headers: {} } });

describe("Tools de GitHub (Octokit mockeado)", () => {
  it("create_repository crea el repo con los parámetros correctos", async () => {
    const createForAuthenticatedUser = vi.fn().mockResolvedValue({
      data: { full_name: "melanie/demo-mcp", private: false, description: "Demo", html_url: "https://github.com/melanie/demo-mcp" },
    });
    const octokit = mockOctokit({ repos: { createForAuthenticatedUser } });

    const text = await createRepository(octokit, { name: "demo-mcp", description: "Demo" });

    expect(createForAuthenticatedUser).toHaveBeenCalledWith({
      name: "demo-mcp",
      description: "Demo",
      private: false,
      auto_init: true,
    });
    expect(text).toContain("melanie/demo-mcp");
  });

  it("create_repository no llama a la API si el nombre es inválido", async () => {
    const createForAuthenticatedUser = vi.fn();
    const octokit = mockOctokit({ repos: { createForAuthenticatedUser } });

    await expect(createRepository(octokit, { name: "x" })).rejects.toBeInstanceOf(ValidationError);
    expect(createForAuthenticatedUser).not.toHaveBeenCalled();
  });

  it("create_issue usa el usuario autenticado si no se pasa owner", async () => {
    const create = vi.fn().mockResolvedValue({
      data: { number: 12, title: "Bug en login", html_url: "https://github.com/melanie/app/issues/12" },
    });
    const octokit = mockOctokit({ issues: { create } });

    const text = await createIssue(octokit, { repo: "app", title: "Bug en login" });

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ owner: "melanie", repo: "app", title: "Bug en login" }));
    expect(text).toContain("#12");
  });

  it("create_issue devuelve mensaje claro cuando el repositorio no existe", async () => {
    const octokit = mockOctokit({ issues: { create: vi.fn().mockRejectedValue(httpError(404)) } });

    await expect(createIssue(octokit, { repo: "no-existe", title: "Hola" })).rejects.toThrow(
      "El repositorio melanie/no-existe no fue encontrado. Verifica el nombre e intenta de nuevo.",
    );
  });

  it("list_repositories informa credenciales inválidas", async () => {
    const octokit = mockOctokit({ repos: { listForAuthenticatedUser: vi.fn().mockRejectedValue(httpError(401)) } });

    await expect(listRepositories(octokit, {})).rejects.toBeInstanceOf(AuthenticationError);
  });

  it("create_commit crea un archivo nuevo codificado en base64", async () => {
    const getContent = vi.fn().mockRejectedValue(httpError(404)); // no existe → archivo nuevo
    const createOrUpdateFileContents = vi.fn().mockResolvedValue({
      data: { commit: { sha: "abc1234567", html_url: "https://github.com/melanie/app/commit/abc1234567" } },
    });
    const octokit = mockOctokit({ repos: { getContent, createOrUpdateFileContents } });

    const text = await createCommit(octokit, {
      repo: "app",
      path: "docs/notas.md",
      content: "Hola mundo",
      message: "docs: agrega notas",
    });

    expect(createOrUpdateFileContents).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "docs/notas.md",
        content: Buffer.from("Hola mundo").toString("base64"),
        sha: undefined,
      }),
    );
    expect(text).toContain("agregado");
  });

  it("create_commit manda el sha cuando el archivo ya existe", async () => {
    const getContent = vi.fn().mockResolvedValue({ data: { type: "file", sha: "sha-viejo" } });
    const createOrUpdateFileContents = vi.fn().mockResolvedValue({ data: { commit: { sha: "nuevo123456" } } });
    const octokit = mockOctokit({ repos: { getContent, createOrUpdateFileContents } });

    const text = await createCommit(octokit, { repo: "app", path: "README.md", content: "x", message: "update" });

    expect(createOrUpdateFileContents).toHaveBeenCalledWith(expect.objectContaining({ sha: "sha-viejo" }));
    expect(text).toContain("modificado");
  });

  it("list_issues filtra los pull requests", async () => {
    const listForRepo = vi.fn().mockResolvedValue({
      data: [
        { number: 1, title: "Issue real", labels: [{ name: "bug" }], html_url: "u1" },
        { number: 2, title: "Soy un PR", labels: [], html_url: "u2", pull_request: {} },
      ],
    });
    const octokit = mockOctokit({ issues: { listForRepo } });

    const text = await listIssues(octokit, { repo: "app" });

    expect(text).toContain("#1 Issue real [bug]");
    expect(text).not.toContain("Soy un PR");
  });

  it("close_issue informa cuando el issue no existe", async () => {
    const octokit = mockOctokit({ issues: { update: vi.fn().mockRejectedValue(httpError(404)) } });

    const promise = closeIssue(octokit, { repo: "app", issueNumber: 999 });
    await expect(promise).rejects.toBeInstanceOf(GitHubAPIError);
    await expect(closeIssue(octokit, { repo: "app", issueNumber: 999 })).rejects.toThrow("El issue #999 no fue encontrado");
  });
});
