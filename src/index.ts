#!/usr/bin/env node
import { config } from "dotenv";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createOctokit } from "./github/client.js";
import { AuthenticationError, toAppError } from "./errors/index.js";
import { logger } from "./utils/logger.js";
import { tools } from "./tools/index.js";

// Carga .env (en Antigravity el token llega por el bloque "env" de la config).
// quiet: evita que dotenv imprima en stdout, que está reservado para el protocolo MCP.
config({ quiet: true } as Parameters<typeof config>[0]);

const token = process.env.GITHUB_TOKEN?.trim();
const octokit = token ? createOctokit(token) : undefined;

const server = new McpServer({
  name: "github-mcp-server",
  version: "1.0.0",
});

for (const tool of tools) {
  server.registerTool(
    tool.name,
    {
      title: tool.title,
      description: tool.description,
      inputSchema: tool.schema.shape,
    },
    async (args: unknown) => {
      logger.info(`Ejecutando tool: ${tool.name}`);
      try {
        if (!octokit) {
          throw new AuthenticationError(
            "Falta configurar GITHUB_TOKEN. Agregalo en el archivo .env o en el bloque \"env\" de la configuración MCP de Antigravity.",
          );
        }
        const text = await tool.handler(octokit, args);
        return { content: [{ type: "text" as const, text }] };
      } catch (error) {
        const appError = toAppError(error, { action: `ejecutar ${tool.name}` });
        logger.error(`Fallo en ${tool.name}: ${appError.type}`, { status: appError.status });
        return {
          content: [{ type: "text" as const, text: `❌ ${appError.message}` }],
          isError: true,
        };
      }
    },
  );
}

async function main(): Promise<void> {
  if (!token) logger.warn("GITHUB_TOKEN no está definido: los tools van a responder con error de autenticación.");
  const transport = new StdioServerTransport();
  await server.connect(transport);
  logger.info(`GitHub MCP Server listo (stdio) con ${tools.length} tools`);
}

main().catch((error) => {
  logger.error("Error fatal al iniciar el server", { message: (error as Error)?.message });
  process.exit(1);
});
