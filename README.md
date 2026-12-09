# 🤖 GitHub MCP Server

MCP Server en **Node.js + TypeScript** que le permite a un agente de IA (Gemini, Claude u otro LLM) **automatizar tareas de GitHub usando lenguaje natural**: crear repositorios, abrir issues, hacer commits y más.

> Proyecto Integrador M5 (Back) — Henry · Autora: Melanie Kamann

---

## 📌 ¿Qué hace y por qué es útil?

En lugar de entrar a GitHub y hacer clics, le pedís al agente en tu IDE:

> *"Creá un repo privado llamado `landing-cliente` y abrí un issue para armar el formulario de contacto"*

El LLM entiende el pedido, elige los tools de este server y los ejecuta contra la API de GitHub.

**Casos de uso**
- Arrancar proyectos nuevos sin salir del IDE.
- Cargar tareas (issues) mientras programás.
- Revisar rápido qué issues quedan abiertos.
- Hacer commits de documentación o configuración con una sola frase.

---

## 🏗️ Arquitectura

```mermaid
flowchart LR
    A[Antigravity<br/>Host / IDE] --> B[LLM<br/>Client]
    B -- JSON-RPC 2.0 por stdio --> C[GitHub MCP Server<br/>Node.js + TS]
    C -- Octokit REST --> D[(GitHub API)]
```

```
Antigravity (Host) -> LLM (Client) -> MCP Server -> GitHub API
```

**Flujo de un pedido**
1. El usuario escribe en lenguaje natural en Antigravity.
2. El LLM descubre los tools del server (`tools/list`) y elige cuál usar.
3. El server **valida los parámetros con Zod**.
4. Llama a GitHub con **Octokit** (con reintentos si hay rate limit o falla la red).
5. Devuelve un texto claro; si algo falla, un **mensaje de error en lenguaje natural**.

**Decisiones técnicas**
| Decisión | Por qué |
|---|---|
| Transporte **stdio** | Es el estándar para servers locales en IDEs; no expone puertos. |
| Un archivo por tool + `ToolDefinition` común | Agregar un tool nuevo = crear un archivo y sumarlo al array. |
| Octokit **inyectado** en cada tool | Permite testear con mocks sin tocar la API real. |
| Errores tipados (`ValidationError`, `GitHubAPIError`, `AuthenticationError`, `NetworkError`) | El LLM recibe mensajes que puede explicarle al usuario. |
| Logs a **stderr** con tokens ocultos | stdout está reservado al protocolo MCP; nunca se filtra el token. |

---

## ✅ Requisitos

- **Node.js 18 o superior** (`node -v`)
- npm
- Una cuenta de GitHub y un **Personal Access Token**
- **Antigravity** instalado (para usarlo con el agente)

---

## ⚙️ Instalación paso a paso

```bash
# 1. Clonar el repo
git clone https://github.com/melaniekamann203-cmyk/github-mcp-server.git
cd github-mcp-server

# 2. Instalar dependencias
npm install

# 3. Crear el archivo .env a partir del ejemplo
cp .env.example .env        # en Windows: copy .env.example .env

# 4. Compilar TypeScript
npm run build

# 5. Correr los tests
npm test
```

---

## 🔑 Configuración

### 1. Obtener el GitHub Personal Access Token
1. Entrá a GitHub → foto de perfil → **Settings**.
2. Abajo de todo: **Developer settings** → **Personal access tokens** → **Tokens (classic)**.
3. **Generate new token (classic)**, ponele un nombre (ej: `mcp-server`) y una fecha de vencimiento.
4. Marcá los scopes de abajo y tocá **Generate token**.
5. **Copialo en ese momento** (GitHub no lo vuelve a mostrar).

### 2. Scopes necesarios
| Scope | Para qué |
|---|---|
| `repo` | Crear repos, issues, commits, branches y PRs (públicos y privados) |
| `user` | Leer el usuario autenticado |
| `admin:org` | Operar sobre repos de organizaciones |

### 3. Configurar `.env`
```env
GITHUB_TOKEN=ghp_tu_token_real
LOG_LEVEL=info
```
⚠️ El `.env` está en `.gitignore`: **nunca lo subas a GitHub**.

### 4. Configurar el MCP server en Antigravity
1. En Antigravity abrí **Plugins** (menú de la izquierda) → pestaña **Installed** → sección **MCP Servers**.
2. Tocá el ícono **Copy Config File Path** (al lado del **+**). Eso copia la ubicación del archivo `mcp_config.json`. En Windows suele ser `C:\Users\TU_USUARIO\.gemini\config\mcp_config.json`.
3. Abrí ese archivo con tu editor (en VS Code: **Archivo → Abrir archivo**, pegá la ruta).
4. Pegá esto, usando la **ruta absoluta** a tu carpeta:

```json
{
  "mcpServers": {
    "github-agent": {
      "command": "node",
      "args": ["C:/Users/TU_USUARIO/proyectos/github-mcp-server/dist/index.js"],
      "env": {
        "GITHUB_TOKEN": "ghp_tu_token_real"
      }
    }
  }
}
```

5. Guardá. En **github-agent** tocá **⋮ → Restart**, o cerrá Antigravity del todo y abrilo de nuevo.
6. Tiene que aparecer **github-agent** con el punto **verde** y **8 tools**.

> ⚠️ Compilá antes con `npm run build`: sin la carpeta `dist` el server no arranca.

---

## 🛠️ Tools disponibles

Todos los tools que piden `owner` lo toman como **opcional**: si no lo indicás, se usa el usuario dueño del token.

### `create_repository`
Crea un repositorio en tu cuenta.
| Parámetro | Tipo | Req. | Detalle |
|---|---|---|---|
| `name` | string | ✅ | 3-100 caracteres, letras, números y guiones |
| `description` | string | | Máx. 350 caracteres |
| `private` | boolean | | Default `false` |
| `autoInit` | boolean | | Crea un README inicial. Default `true` |

💬 *"Creá un repositorio privado llamado `api-turnos` con la descripción 'Backend de turnos'"*

### `create_issue`
Abre un issue.
| Parámetro | Tipo | Req. | Detalle |
|---|---|---|---|
| `owner` | string | | Usuario u organización |
| `repo` | string | ✅ | Nombre del repo |
| `title` | string | ✅ | Máx. 256 caracteres |
| `body` | string | | Acepta Markdown |
| `labels` | string[] | | Etiquetas |

💬 *"Abrí un issue en `api-turnos` titulado 'Validar email en registro' con la etiqueta bug"*

### `list_repositories`
Lista tus repositorios.
| Parámetro | Tipo | Req. | Detalle |
|---|---|---|---|
| `visibility` | `all` \| `public` \| `private` | | Default `all` |
| `sort` | `created` \| `updated` \| `pushed` \| `full_name` | | Default `updated` |
| `perPage` | number | | 1-100, default 30 |

💬 *"Mostrame mis últimos 10 repositorios privados"*

### `create_commit`
Agrega o modifica **un archivo** y hace el commit.
| Parámetro | Tipo | Req. | Detalle |
|---|---|---|---|
| `owner` | string | | |
| `repo` | string | ✅ | |
| `path` | string | ✅ | Ruta relativa, ej `docs/notas.md` (sin `..`) |
| `content` | string | ✅ | Contenido completo del archivo |
| `message` | string | ✅ | Mensaje del commit |
| `branch` | string | | Default: branch principal |

💬 *"En `api-turnos` creá `docs/setup.md` con los pasos de instalación y commiteá con 'docs: agrega setup'"*

### `list_issues`
Lista los issues **abiertos** (sin pull requests).
| Parámetro | Tipo | Req. | Detalle |
|---|---|---|---|
| `owner` | string | | |
| `repo` | string | ✅ | |
| `perPage` | number | | 1-100, default 30 |

💬 *"¿Qué issues abiertos tiene `api-turnos`?"*

### ⭐ Extra credit

#### `create_branch`
| Parámetro | Tipo | Req. | Detalle |
|---|---|---|---|
| `owner` | string | | |
| `repo` | string | ✅ | |
| `branch` | string | ✅ | Nombre de la nueva branch |
| `fromBranch` | string | | Default: branch principal |

💬 *"Creá la branch `feature/login` en `api-turnos`"*

#### `close_issue`
| Parámetro | Tipo | Req. | Detalle |
|---|---|---|---|
| `owner` | string | | |
| `repo` | string | ✅ | |
| `issueNumber` | number | ✅ | Entero positivo |
| `comment` | string | | Comentario antes de cerrar |

💬 *"Cerrá el issue #3 de `api-turnos` comentando 'Resuelto en el último commit'"*

#### `create_pull_request`
| Parámetro | Tipo | Req. | Detalle |
|---|---|---|---|
| `owner` | string | | |
| `repo` | string | ✅ | |
| `title` | string | ✅ | |
| `head` | string | ✅ | Branch con los cambios |
| `base` | string | | Default: branch principal |
| `body` | string | | Descripción |

💬 *"Abrí un PR de `feature/login` a `main` en `api-turnos` titulado 'Agrega login'"*

---

## 🎬 Ejemplo de flujo completo

1. *"Creá un repo público llamado `demo-mcp-henry`"* → `create_repository`
2. *"Creá la branch `feature/docs`"* → `create_branch`
3. *"En esa branch agregá `docs/intro.md` con un texto de bienvenida"* → `create_commit`
4. *"Abrí un PR de `feature/docs` a `main`"* → `create_pull_request`
5. *"Abrí un issue para agregar tests"* → `create_issue`
6. *"Listá los issues abiertos"* → `list_issues`
7. *"Cerrá el issue #1"* → `close_issue`

---

## 🧯 Manejo de errores

| Tipo | Cuándo | Ejemplo de mensaje |
|---|---|---|
| `ValidationError` | Parámetros inválidos (Zod) | "Los datos enviados no son válidos: • name: El nombre del repositorio debe tener al menos 3 caracteres" |
| `GitHubAPIError` | 404, 403, 422, 5xx, rate limit | "El repositorio melanie/x no fue encontrado. Verifica el nombre e intenta de nuevo." |
| `AuthenticationError` | 401 o falta el token | "No se pudo autenticar con GitHub. Revisá que el GITHUB_TOKEN sea válido…" |
| `NetworkError` | Sin conexión / DNS | "No se pudo conectar con GitHub. Verificá tu conexión…" |

**Retry logic:** los errores temporales (429, rate limit, 502/503/504, red) se reintentan hasta 3 veces con backoff exponencial (respeta `retry-after`). Los errores definitivos (404, 401, 422) no se reintentan.

---

## 🧪 Tests

```bash
npm test            # corre todos los tests una vez
npm run test:watch  # modo watch
```

Hay **26 tests unitarios** con Vitest, en 3 archivos:

| Archivo | Qué cubre |
|---|---|
| `tests/schemas.test.ts` | Inputs válidos pasan, inválidos fallan |
| `tests/github.test.ts` | Tools con **Octokit mockeado** + casos edge (repo inexistente, credenciales inválidas, issue inexistente) |
| `tests/errors.test.ts` | Transformación de errores a lenguaje natural, ocultamiento de tokens y retry logic |

**Estrategia:** cada tool recibe Octokit como parámetro (inyección de dependencias), así en los tests se pasa un objeto falso con `vi.fn()` y nunca se llama a la API real.

**Debug con MCP Inspector**
```bash
npm run build
npm run inspector
```

---

## 📁 Estructura

```
src/
├── index.ts               # Server MCP: registra los tools y conecta por stdio
├── github/client.ts       # Octokit + helpers (validación, reintentos, owner por defecto)
├── schemas/index.ts       # Schemas de Zod de todos los tools
├── errors/index.ts        # Tipos de error y traducción a lenguaje natural
├── utils/
│   ├── logger.ts          # Logs a stderr, oculta tokens
│   └── retry.ts           # Backoff exponencial
└── tools/                 # Un archivo por tool
tests/
├── schemas.test.ts
├── github.test.ts
└── errors.test.ts
```

---

## 🩺 Troubleshooting

| Problema | Solución |
|---|---|
| Los tools no aparecen en Antigravity | Revisá que la ruta en `args` sea **absoluta**, que exista `dist/index.js` (`npm run build`) y refrescá los MCP servers. |
| "Falta configurar GITHUB_TOKEN" | Agregá el token en el bloque `env` de `mcp_config.json` o en `.env`. |
| "No se pudo autenticar con GitHub" | El token venció o le faltan scopes: generá uno nuevo con `repo`, `user`, `admin:org`. |
| "El repositorio … no fue encontrado" | Revisá el nombre exacto y el `owner` (si el repo es de una organización, indicalo). |
| Error 409 en `create_commit` | El repo está vacío: crealo con `autoInit: true` o hacé un primer commit. |
| El server se corta al iniciar | No uses `console.log` en el código: stdout es del protocolo MCP. Usá `logger`. |
| `node` no se reconoce | Instalá Node 18+ y reiniciá Antigravity. |

---

## 📄 Licencia

MIT
