# mise.

Personal recipe library with collaborative cookbooks, structured recipes, PWA support and MCP integration – fully self-hostable.

> **Status:** pre-release, not yet published as a release. Usable today: local accounts with invitations, cookbooks with sharing, structured recipes with editor, images, cooking mode with timers, shopping list (offline-capable), MCP server with OAuth for ChatGPT, REST API with OpenAPI, Docker/Compose/Helm. Also: optional single sign-on (OpenID Connect) and Valkey for multi-replica rate limits. See [`docs/ROADMAP.md`](docs/ROADMAP.md) for the honest, detailed status.

## Documentation

| Document                                                     | Content                                                    |
| ------------------------------------------------------------ | ---------------------------------------------------------- |
| [`docs/MASTERPROMPT.md`](docs/MASTERPROMPT.md)               | Complete product specification                             |
| [`AGENTS.md`](AGENTS.md)                                     | Rules for contributors and AI agents                       |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)               | Architecture, data model, permissions                      |
| [`docs/DESIGN.md`](docs/DESIGN.md)                           | Themes, design tokens, typography                          |
| [`docs/ROADMAP.md`](docs/ROADMAP.md)                         | What is done, partial and open                             |
| [`docs/API.md`](docs/API.md)                                 | REST API, OpenAPI document, errors                         |
| [`docs/MCP.md`](docs/MCP.md)                                 | MCP server and ChatGPT setup                               |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)                   | Docker, Compose, Helm, backups                             |
| [`docs/RELEASE.md`](docs/RELEASE.md)                         | Versioning and releases                                    |
| [`integrations/home-assistant`](integrations/home-assistant) | Home Assistant integration (shopping lists as to-do lists) |

## Local development

Requirements: Node.js ≥ 22, pnpm 10, PostgreSQL ≥ 15 (with the `pg_trgm` extension available).

```bash
pnpm install
cp .env.example .env        # adjust DATABASE_URL
pnpm db:migrate             # optional – also runs automatically at startup
pnpm dev
```

### Commands

| Command                                           | Purpose                                                                                                                                    |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm dev`                                        | Development server                                                                                                                         |
| `pnpm build` / `pnpm preview`                     | Production build / run it locally                                                                                                          |
| `pnpm lint` / `pnpm format` / `pnpm format:check` | ESLint / Prettier                                                                                                                          |
| `pnpm typecheck`                                  | TypeScript (strict) via `vue-tsc`                                                                                                          |
| `pnpm test:unit`                                  | Unit tests (Vitest)                                                                                                                        |
| `pnpm test:integration`                           | Integration tests against PostgreSQL (`TEST_DATABASE_URL`, default `postgres://mise:mise@localhost:5432/mise_test`; the database is reset) |
| `pnpm test`                                       | Unit + integration tests                                                                                                                   |
| `pnpm test:e2e`                                   | Playwright (iPhone + desktop) against a production build (`E2E_DATABASE_URL`, default `…/mise_e2e`)                                        |
| `pnpm db:generate`                                | Generate a migration from schema changes                                                                                                   |
| `pnpm db:migrate`                                 | Apply migrations (advisory-locked, safe with several instances)                                                                            |
| `pnpm admin <command>`                            | Emergency admin CLI (reset password, roles, status), see `docs/DEPLOYMENT.md`                                                              |
| `pnpm icons`                                      | Regenerate all app icons from the brand mark                                                                                               |

Health probes: `GET /api/health/live` and `GET /api/health/ready` (503 until startup and migrations have finished). API description: `GET /api/v1/openapi.json`.

## License

Mise is source-available under the [PolyForm Strict License 1.0.0](LICENSE.md): noncommercial use only, no distribution and no modified or derived works. See [`NOTICE.md`](NOTICE.md) for a summary and third-party licenses.
