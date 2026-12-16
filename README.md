# Workflow Engine

A TypeScript monorepo for an AI workflow platform. Bun manages the workspaces and runs NestJS. Turborepo coordinates development, builds, tests, and type checks. Next.js runs on Node.js.

| Workspace                                    | Purpose                                            |
| -------------------------------------------- | -------------------------------------------------- |
| `apps/web`                                   | Next.js App Router frontend on port 3000           |
| `apps/api`                                   | NestJS HTTP API on port 3001                       |
| `packages/contracts`                         | TypeScript types shared by both apps               |
| [`packages/graph`](packages/graph/README.md) | Graph validation, traversal and execution planning |
| [`packages/fsm`](packages/fsm/README.md)     | Workflow run and node attempt state transitions    |

**Upgrading from the prompt-list schema?** Stop the old API and back up PostgreSQL before starting the new API or importer. The [graph migration](docs/database/README.md#upgrade) verifies the conversion and removes the old `steps` column. The HTTP contract stays the same.

## Run with rootless Podman on Linux

Use Podman, a systemd user session and the Docker Compose v2 or newer CLI plugin. The project script starts the user Podman socket when needed and selects it only for its own commands. Docker Desktop can stay stopped.

On a fresh checkout, copy `.env.example` to `.env` and set a random `POSTGRES_PASSWORD`. Keep the original password when reusing a volume. Run from the repository root.

```sh
bun run podman:up
```

Without Bun, run `./scripts/podman.sh` directly. This builds both targets from the Dockerfile, starts the services in the background and waits for health checks. Open [the workflow library](http://localhost:3000) or [API health](http://localhost:3001/health). PostgreSQL listens on localhost port 5433. Set `WEB_PORT`, `API_PORT` or `POSTGRES_PORT` in `.env` to override host ports.

| Command                                       | Action                                                                    |
| --------------------------------------------- | ------------------------------------------------------------------------- |
| `bun run podman:ps`                           | Show service status                                                       |
| `bun run podman:logs`                         | Follow logs for all services                                              |
| `./scripts/podman.sh backup`                  | Save a PostgreSQL archive under `backups/` and verify the archive listing |
| `bun run podman:down`                         | Remove project containers and keep the named database volume              |
| `./scripts/podman.sh up -d --no-build --wait` | Start the last built images without rebuilding                            |

Before upgrading an existing prompt-list database, run `./scripts/podman.sh stop api web`, ensure PostgreSQL is running, then run `./scripts/podman.sh backup`. Keep the backup private. Avoid `down -v` unless you intend to delete the database.

### Docker alternative

Docker Desktop and Podman have separate volumes. Stop the active stack before switching engines and transfer a PostgreSQL backup to preserve your data. With Docker selected, use `docker compose up -d --build --wait`.

## Local development

Use Bun 1.4.2 and Node.js 24. Configure the root `.env` as above. Run the following from the repository root with the web and API containers stopped to free their ports.

```sh
bun install --frozen-lockfile
./scripts/podman.sh up -d --wait postgres
bun run dev
```

To run one app at a time, use `bun run dev --filter=@workflow/api` or `bun run dev --filter=@workflow/web`. If changing the local API port, set `API_URL` to match, for example `http://127.0.0.1:4001`. To use a different PostgreSQL instance, set `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, `POSTGRES_DB` and `POSTGRES_PASSWORD`.

## Import existing SQLite workflows

With PostgreSQL running and dependencies installed, run `bun run db:import` at the repository root. The importer reads `apps/api/workflows.sqlite` in read-only mode. To use another file, run `bun run db:import /absolute/path/to/workflows.sqlite`. It preserves workflow IDs, prompts and timestamps, skips IDs already present, and leaves the source file unchanged. SQLite files are excluded from Docker builds.

## Continuous integration

[GitHub Actions](https://github.com/Lexisync-dev/workflow-engine/actions/workflows/ci.yml) runs on pull requests, pushes to `main` and manual dispatch. The [CI workflow](.github/workflows/ci.yml) installs the frozen Bun lockfile, runs Biome, validates Compose, type-checks all workspaces, tests against a fresh PostgreSQL 17 service and builds both apps. No repository secrets are required.

## Git hooks

Run `bun install --frozen-lockfile` at the repository root to activate Husky. Before a commit, Biome checks files selected by Git staging without rewriting them. Before a push, Turborepo runs the workspace type checks. Neither hook needs PostgreSQL. Run `bun run prepare` to reinstall the hooks after changing your Git configuration.

## Checks and production builds

| Command             | Action                                               |
| ------------------- | ---------------------------------------------------- |
| `bun run lint`      | Check formatting, imports, and lint rules with Biome |
| `bun run format`    | Format source files                                  |
| `bun run typecheck` | Check all five workspaces                            |
| `bun run test`      | Test the FSM, graph, editor, API and migrations      |
| `bun run build`     | Compile the API and build the web app                |
| `bun run start`     | Start both apps after a successful build             |

## React Flow editor

The homepage opens an unsaved example. Select **New workflow** for a blank canvas or **Workflows** to open and delete saved definitions. Click the title to change the name or description.

Click or drag a template from the step library onto the canvas. Click a node to edit or remove it. Select an edge to disconnect two prompts, then drag from an output to an input to reconnect them. **Auto layout** arranges the steps in connection order.

**Save workflow** sends a single chain of up to 50 prompts to the API. The editor prevents cycles and branching, and blocks saving disconnected steps. Card positions are saved in browser storage separately for desktop and mobile. Templates are editable text prompts.

This scaffold has no authentication or AI execution. Keep both services private. Anyone who can access the web app or API can modify all workflows.

| Method | Route          | Result                           |
| ------ | -------------- | -------------------------------- |
| POST   | /workflows     | Create a workflow (201)          |
| GET    | /workflows     | List most recently updated first |
| GET    | /workflows/:id | Fetch a workflow                 |
| PATCH  | /workflows/:id | Update supplied fields only      |
| DELETE | /workflows/:id | Permanently delete (204)         |

Example request body for POST

```json
{
  "name": "Research brief",
  "description": "Turn notes into a short report",
  "steps": ["Extract key findings", "Write a summary in three bullets"]
}
```

Only `name` is required on creation. Names accept up to 120 characters and descriptions up to 1,000. Supply up to 50 nonempty prompts of up to 4,000 characters each. Sending `steps` replaces the entire list. Use an empty array to clear it. Invalid input returns 400 and missing records return 404.

## TypeORM and PostgreSQL

The API runs pending migrations at startup with schema synchronization disabled. Workflow versions store prompts in connected nodes with JSONB configuration. Runs reference a published version and track attempts per node. Register new migrations in `apps/api/src/database/options.ts`.

Run `bun run test` with the PostgreSQL service running. Tests create and drop a randomly named database using the configured role, which needs permission to create databases. The default local Compose role has this permission.

See the [TypeORM schema](docs/database/README.md) for the relationship diagram, rollout plan and isolated SQL checks.
