import { z } from "zod";

/* ---------- Piezas reutilizables ---------- */

/** Nombre para CREAR un repo: 3-100 caracteres, letras, números y guiones (regla de la consigna). */
export const newRepoNameSchema = z
  .string({ required_error: "El nombre del repositorio es obligatorio" })
  .trim()
  .min(3, "El nombre del repositorio debe tener al menos 3 caracteres")
  .max(100, "El nombre del repositorio no puede superar los 100 caracteres")
  .regex(/^[A-Za-z0-9-]+$/, "El nombre del repositorio solo puede tener letras, números y guiones (sin espacios)")
  .refine((v) => !v.startsWith("-") && !v.endsWith("-"), "El nombre no puede empezar ni terminar con guion");

/**
 * Nombre de un repo YA EXISTENTE: GitHub además permite "_" y ".",
 * así que somos un poco más flexibles para poder encontrarlo.
 */
export const existingRepoNameSchema = z
  .string({ required_error: "El nombre del repositorio es obligatorio" })
  .trim()
  .min(1, "El nombre del repositorio es obligatorio")
  .max(100, "El nombre del repositorio no puede superar los 100 caracteres")
  .regex(/^[A-Za-z0-9_.-]+$/, "El nombre del repositorio tiene caracteres inválidos");

/** Usuario u organización de GitHub (máx. 39 caracteres, letras, números y guiones). */
export const ownerSchema = z
  .string()
  .trim()
  .min(1)
  .max(39, "El usuario u organización no puede superar los 39 caracteres")
  .regex(/^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/, "El usuario u organización no es válido")
  .optional()
  .describe("Dueño del repo (usuario u organización). Si se omite, se usa el usuario autenticado.");

export const branchNameSchema = z
  .string()
  .trim()
  .min(1, "El nombre de la branch es obligatorio")
  .max(255)
  .regex(/^[A-Za-z0-9._/-]+$/, "La branch solo puede tener letras, números, '.', '_', '-' y '/'")
  .refine((v) => !v.includes("..") && !v.startsWith("/") && !v.endsWith("/") && !v.endsWith(".lock"), {
    message: "El nombre de la branch no es válido para Git",
  });

const perPageSchema = z.number().int().min(1).max(100).default(30).describe("Cantidad de resultados (1-100)");

/* ---------- Schemas de cada tool ---------- */

export const createRepositorySchema = z.object({
  name: newRepoNameSchema.describe("Nombre del nuevo repositorio"),
  description: z.string().max(350, "La descripción no puede superar los 350 caracteres").optional().describe("Descripción del repositorio"),
  private: z.boolean().default(false).describe("true para que sea privado"),
  autoInit: z.boolean().default(true).describe("Crear con un README inicial"),
});

export const createIssueSchema = z.object({
  owner: ownerSchema,
  repo: existingRepoNameSchema.describe("Nombre del repositorio"),
  title: z.string().trim().min(1, "El título del issue es obligatorio").max(256, "El título no puede superar los 256 caracteres").describe("Título del issue"),
  body: z.string().max(65_536).optional().describe("Descripción del issue (acepta Markdown)"),
  labels: z.array(z.string().min(1)).max(20).optional().describe("Etiquetas opcionales"),
});

export const listRepositoriesSchema = z.object({
  visibility: z.enum(["all", "public", "private"]).default("all").describe("Filtrar por visibilidad"),
  sort: z.enum(["created", "updated", "pushed", "full_name"]).default("updated").describe("Orden"),
  perPage: perPageSchema,
});

export const createCommitSchema = z.object({
  owner: ownerSchema,
  repo: existingRepoNameSchema.describe("Nombre del repositorio"),
  path: z
    .string()
    .trim()
    .min(1, "La ruta del archivo es obligatoria")
    .refine((p) => !p.startsWith("/") && !p.split("/").includes(".."), "La ruta debe ser relativa y no puede contener '..'")
    .describe("Ruta del archivo dentro del repo, ej: docs/notas.md"),
  content: z.string().describe("Contenido completo del archivo (texto)"),
  message: z.string().trim().min(1, "El mensaje del commit es obligatorio").max(500).describe("Mensaje del commit"),
  branch: branchNameSchema.optional().describe("Branch destino (por defecto la principal)"),
});

export const listIssuesSchema = z.object({
  owner: ownerSchema,
  repo: existingRepoNameSchema.describe("Nombre del repositorio"),
  perPage: perPageSchema,
});

/* ---------- Extra credit ---------- */

export const createBranchSchema = z.object({
  owner: ownerSchema,
  repo: existingRepoNameSchema.describe("Nombre del repositorio"),
  branch: branchNameSchema.describe("Nombre de la nueva branch"),
  fromBranch: branchNameSchema.optional().describe("Branch de origen (por defecto la principal)"),
});

export const closeIssueSchema = z.object({
  owner: ownerSchema,
  repo: existingRepoNameSchema.describe("Nombre del repositorio"),
  issueNumber: z.number().int().positive("El número de issue debe ser positivo").describe("Número del issue"),
  comment: z.string().max(65_536).optional().describe("Comentario opcional antes de cerrar"),
});

export const createPullRequestSchema = z.object({
  owner: ownerSchema,
  repo: existingRepoNameSchema.describe("Nombre del repositorio"),
  title: z.string().trim().min(1, "El título del PR es obligatorio").max(256).describe("Título del pull request"),
  head: branchNameSchema.describe("Branch con los cambios"),
  base: branchNameSchema.optional().describe("Branch destino (por defecto la principal)"),
  body: z.string().max(65_536).optional().describe("Descripción del PR"),
});

export type CreateRepositoryInput = z.infer<typeof createRepositorySchema>;
export type CreateIssueInput = z.infer<typeof createIssueSchema>;
export type ListRepositoriesInput = z.infer<typeof listRepositoriesSchema>;
export type CreateCommitInput = z.infer<typeof createCommitSchema>;
export type ListIssuesInput = z.infer<typeof listIssuesSchema>;
export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type CloseIssueInput = z.infer<typeof closeIssueSchema>;
export type CreatePullRequestInput = z.infer<typeof createPullRequestSchema>;
