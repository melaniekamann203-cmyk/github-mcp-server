import { describe, expect, it, vi } from "vitest";
import { ZodError, z } from "zod";
import {
  AuthenticationError,
  GitHubAPIError,
  NetworkError,
  ValidationError,
  toAppError,
} from "../src/errors/index.js";
import { redact } from "../src/utils/logger.js";
import { withRetry } from "../src/utils/retry.js";

/** Simula un RequestError de Octokit. */
function githubError(status: number, headers: Record<string, string> = {}, data?: unknown) {
  return Object.assign(new Error(`HTTP ${status}`), { status, response: { headers, data } });
}

describe("Transformación de errores a lenguaje natural", () => {
  it("convierte un 404 en el mensaje del repositorio no encontrado", () => {
    const err = toAppError(githubError(404), { owner: "melanie", repo: "no-existe" });
    expect(err).toBeInstanceOf(GitHubAPIError);
    expect(err.message).toBe(
      "El repositorio melanie/no-existe no fue encontrado. Verifica el nombre e intenta de nuevo.",
    );
  });

  it("convierte un 401 en AuthenticationError", () => {
    const err = toAppError(githubError(401));
    expect(err).toBeInstanceOf(AuthenticationError);
    expect(err.message).toContain("GITHUB_TOKEN");
  });

  it("detecta errores de red y los convierte en NetworkError", () => {
    const err = toAppError(Object.assign(new Error("fetch failed"), { cause: { code: "ENOTFOUND" } }));
    expect(err).toBeInstanceOf(NetworkError);
  });

  it("detecta rate limit (403 con x-ratelimit-remaining = 0)", () => {
    const err = toAppError(githubError(403, { "x-ratelimit-remaining": "0" }));
    expect(err).toBeInstanceOf(GitHubAPIError);
    expect(err.message).toContain("límite");
  });

  it("informa cuando un repositorio ya existe (422)", () => {
    const err = toAppError(
      githubError(422, {}, { errors: [{ message: "name already exists on this account" }] }),
      { repo: "mi-repo" },
    );
    expect(err.message).toContain("Ya existe");
  });

  it("convierte un ZodError en ValidationError legible", () => {
    let zodError: ZodError | undefined;
    try {
      z.object({ name: z.string().min(3, "muy corto") }).parse({ name: "a" });
    } catch (e) {
      zodError = e as ZodError;
    }
    const err = toAppError(zodError);
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.message).toContain("name: muy corto");
  });

  it("oculta tokens de GitHub en los logs", () => {
    const text = redact("token=ghp_abcdefghijklmnopqrstuvwxyz123456");
    expect(text).not.toContain("ghp_abc");
    expect(text).toContain("[TOKEN_OCULTO]");
  });
});

describe("Retry logic", () => {
  it("reintenta cuando hay rate limit (429) y después funciona", async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const fn = vi.fn().mockRejectedValueOnce(githubError(429)).mockResolvedValueOnce("ok");

    await expect(withRetry(fn, { sleep })).resolves.toBe("ok");
    expect(fn).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it("NO reintenta errores definitivos como 404", async () => {
    const sleep = vi.fn();
    const fn = vi.fn().mockRejectedValue(githubError(404));

    await expect(withRetry(fn, { sleep })).rejects.toMatchObject({ status: 404 });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });
});
