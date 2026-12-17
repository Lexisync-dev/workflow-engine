# Workflow Engine

A TypeScript monorepo for an AI workflow platform. Bun manages the workspaces and runs NestJS. Turborepo coordinates development, builds, tests, and type checks. Next.js runs on Node.js.

| Workspace                                      | Purpose                                              |
| ---------------------------------------------- | ---------------------------------------------------- |
| `apps/web`                                     | Next.js App Router frontend on port 3000             |
| `apps/api`                                     | NestJS HTTP API on port 3001                         |
| `apps/worker`                                  | BullMQ processing and interrupted run recovery       |
| `packages/types`                               | Shared JSON, workflow and lifecycle types            |
| `packages/contracts`                           | HTTP validation and response types                   |
| `packages/database`                            | TypeORM entities, migrations and persistence         |
| `packages/node-definitions`                    | Browser-safe node configuration and ports            |
| `packages/nodes`                               | Server handlers and replay policy                    |
| `packages/config`                              | Server environment and connection settings           |
| `packages/ui`                                  | Reusable React components                            |
| `packages/queue`                               | Job producer, payload and Redis configuration        |
| `tests/integration`                            | Cross-application tests and fixtures                 |
| [`packages/graph`](packages/graph/README.md)   | Graph validation, traversal and execution planning   |
| [`packages/engine`](packages/engine/README.md) | Workflow scheduling, node execution and port routing |
| [`packages/fsm`](packages/fsm/README.md)       | Workflow run and node attempt state transitions      |

See the [architecture guide](docs/architecture/README.md) for package boundaries and the execution path.

**Upgrading from the prompt-list schema?** Stop the old API and back up PostgreSQL before starting the new API or importer. The [graph migration](docs/database/README.md#upgrade) verifies the conversion and removes the old `steps` column. The HTTP contract stays the same.

See the [development guide](docs/development/README.md) for feature locations and [execution guide](docs/execution-engine/README.md) for scheduling and recovery. Browse [saved workflows](http://localhost:3000/workflows) to open an editor or execution history directly.

## Build and run a workflow

Open the [playground](http://localhost:3000/playground). Try **Load example** for a branching workflow or **New** to start with a blank canvas. The browser keeps the current canvas locally. Saved definitions and worker outputs persist in PostgreSQL. Keep secrets out of both.

1. Add **Manual trigger** and enter a JSON object such as `{"total":12}`.
2. Add **Math**, leave the field as `total`, and set the multiplier to `4`. Add **Output**.
3. Drag between ports to connect Manual trigger → Math → Output, or select each source node and use its connection picker.
4. Choose **Test workflow**. Inspect Output to verify that `total` is 48. Select another node to inspect its output. Select a connection and press Delete or use the disconnect control in node settings.

5. Name the workflow and choose **Save**. You can save unfinished graphs. **Open saved…** loads the latest draft or published version from the local workspace.
6. Choose **Publish** to validate and freeze the saved version. Saving further edits creates the next draft. If another tab has changed the workflow, reopen it before continuing.
7. With Redis and a [worker](#distributed-execution-with-bullmq) running, choose **Run workflow**. Inspect the run status and select nodes for their outputs. Refreshing the page resumes tracking. Reopening a published version displays its latest run. If queue delivery fails, **Retry delivery** submits the same queued run ID.

8. Open **History** on the canvas to browse worker runs across all published versions, newest first. Select a run, then a node to inspect its input, output, timing and errors. Use the attempt selector for retries. Closing history preserves the current canvas, including unsaved edits. Temporary tests do not appear in history.

9. Select a failed worker run and choose **Retry from failed node**. History opens the new run and marks successful upstream results as **Reused**. The worker uses the original published version and input, runs the failed node first, then finishes remaining work. The original failure stays in history. If settings caused the error, edit the workflow, publish a new version and run it normally. **Retry delivery** resubmits an existing queued job when Redis was unavailable.

10. In **History**, select a queued or running execution, choose **Cancel run** and confirm. Completed node outputs stay available. Cancellation closes active attempts and prevents later nodes from starting. A handler already in progress can finish, but the worker discards its result. Cancellation cannot undo external side effects.

11. Select any execution in **History** and choose **Rerun**. Review the original trigger JSON and select **Run with same input**, or change the JSON object and select **Run with edited input**. **Reset input** restores the selected run’s input. Each rerun uses the selected published version, starts from the manual trigger and executes every active node again. Your draft, published settings and previous results stay unchanged.

The [history inspector](apps/api/src/modules/executions/services/history.service.ts) reconstructs inputs from the immutable trigger settings and successful upstream outputs for the recorded version. Each incoming value shows its source node and port. Only active branches contribute to merges. Viewing history never re-executes handlers.

**Set field** adds or replaces a top-level property. **Condition** routes an object through one of two ports. **Merge** combines objects from active branches, with later inputs overwriting earlier fields. All nodes must be reachable from a single manual trigger.

The [preview endpoint](apps/api/src/modules/executions/playground.controller.ts) accepts up to 40 nodes and 80 edges at `POST /playground/execute`. It validates the graph and runs only the built-in local handlers. Preview records are rolled back in PostgreSQL after execution. The playground is separate from the saved prompt library.

## Execute a published workflow

The [NestJS engine adapter](apps/api/src/modules/executions/services/execution-engine.service.ts) accepts a registry of handlers keyed by node kind. For example, a graph with a manual trigger and a transform can use the following handlers.

```ts
const engine = app.get(ExecutionEngineService);
const queued = await engine.enqueue(versionId, { order: 123 });
const run = await engine.execute(queued.id, {
  manual: ({ input }) => ({ out: input }),
  transform: ({ inputs }) => ({ out: { original: inputs[0].value } }),
});
```

Each handler receives the run input, node configuration and incoming values with their source IDs and target ports. Return a JSON object keyed by output port. Only emitted ports activate their connections. The engine processes each active node once in topological order, so joins receive all active inputs. The final output contains executed leaf nodes. The [runtime](packages/engine/README.md#persistent-execution) owns run and attempt transitions. By default a handler failure stops the run. For idempotent handlers, pass `{ maxAttempts: 2 }` as the third argument to retry a failed node once. Calling `engine.cancel(runId)` closes active attempts and discards late results.

Execution defaults to one handler at a time. Pass `{ maxConcurrency: 4 }` as the third argument to enable [parallel execution](packages/engine/README.md#parallel-execution) of up to four ready nodes per run. Delayed node retries remain future work. The separate prompt editor still stores prompt chains. Run the [integration tests](tests/integration) with `bun run --cwd tests/integration test` against local PostgreSQL.

## Distributed execution with BullMQ

Start PostgreSQL, Redis and the API before running workers. The API applies migrations. Compose includes one independent worker image, plus Redis with append-only persistence and eviction disabled. Scale with `./scripts/podman.sh up -d --no-build --scale worker=3` after building. Each worker opens its own PostgreSQL pool and Redis connections. Keep Redis on a trusted network. Compose binds the unauthenticated host port to loopback.

For host development, run `bun install --frozen-lockfile` and `./scripts/podman.sh up -d --wait postgres redis`. Start the API and run the worker in another terminal. Use a published graph with supported handlers. Replace the placeholders below with UUIDs.

```sh
bun run --cwd apps/worker dev
# In another terminal, create a run and print its ID
bun run --cwd apps/api dispatch version <published-version-id>
# Re-submit an existing queued run without creating a new one
bun run --cwd apps/api dispatch retry <run-id>
```

In NestJS, use the [queue producer](apps/api/src/infrastructure/queue/run-queue.service.ts) when you want background execution.

```ts
const queue = app.get(RunQueueService);
const run = await queue.enqueue(versionId, { order: 123 });
// For an existing, committed queued run, use await queue.dispatch(runId).
```

The [worker](apps/worker/src/main.ts) uses the local manual, set, math, condition, merge and output handlers. A manual trigger without configured JSON emits the stored run input. Unsupported kinds, including prompt nodes without a provider, fail plan validation. Register additional trusted handlers in [run-job.ts](apps/worker/src/processors/workflow.processor.ts) on every worker before dispatching such graphs. Saving, publication and the rollback-only preview work independently of Redis. Existing queued rows are never automatically submitted.

- Set `WORKER_CONCURRENCY` to 1–1024 simultaneous runs per process (default 4). Each run retains sequential execution by default. Host processes use `REDIS_HOST` and `REDIS_PORT` (defaults 127.0.0.1 and 6379), with optional `REDIS_PASSWORD` for an external server. Use a dedicated Redis instance per environment.
- PostgreSQL commits the run before BullMQ receives its UUID as both job ID and sole payload field. A publish failure raises `DispatchError` with the committed run ID. The producer discards the failed connection so the next dispatch can reconnect. Retry dispatch with that ID. A crash between writes can also leave a queued row without a job.
- BullMQ deduplicates outstanding jobs on `workflow-runs`. The engine locks the run row and records the start transition atomically. Duplicate deliveries for runs with live leases or terminal runs are acknowledged without invoking handlers. Cancellation and node failures remain recorded in PostgreSQL. Job completion means delivery finished. Inspect `workflow_runs`, `workflow_run_transitions` and `node_attempts` for execution results.
- Delivery errors get up to three attempts with exponential backoff starting at one second. Finished jobs are removed from Redis.
- SIGINT and SIGTERM drain active jobs before closing the database. Compose allows one minute. Increase the grace period for longer handlers.

Run `bun run --cwd tests/integration test queue` for offline tests. Set `TEST_REDIS=1` with disposable Redis to include BullMQ deduplication and shutdown. The full API suite requires PostgreSQL with permission to create a temporary test database.

### Worker crash recovery

Start the updated API first to run the [lease migration](packages/database/src/migrations/1797460000000-worker-leases.ts). Drain old workers before deploying the new worker image. Each BullMQ execution gets a 30-second PostgreSQL lease renewed every 10 seconds. Workers check for expired runs at startup and every 10 seconds. Recovery requires a healthy worker, Redis and PostgreSQL.

A replacement locks the run, changes the ownership token and resumes the same run ID. It reconstructs branches and joins from successful outputs. It marks interrupted attempts failed and assigns fresh attempt numbers. Late writes from the old worker are rejected. Recovery jobs use the run ID and recovery count for deduplication. A run can be taken over three times before it fails.

Only interrupted handlers on the [replay allowlist](packages/nodes/src/registry.ts) may be automatically repeated. Other interrupted handlers fail the run for manual review. External side effects have no exactly-once guarantee. Review idempotency before adding a handler to the list.

In-process runs, existing runs without a lease and queued rows that never reached Redis are outside recovery. Inspect the [lease fields and attempt history](docs/database/README.md#worker-leases) before intervening.

## Run with rootless Podman on Linux

Use Podman, a systemd user session and the Docker Compose v2 or newer CLI plugin. The project script starts the user Podman socket when needed and selects it only for its own commands. Docker Desktop can stay stopped.

On a fresh checkout, copy `.env.example` to `.env` and set a random `POSTGRES_PASSWORD`. Keep the original password when reusing a volume. Run from the repository root.

```sh
bun run podman:up
```

Without Bun, run `./scripts/podman.sh` directly. This builds the API, worker and web targets from [individual Dockerfiles](infrastructure/containers), starts the services in the background and waits for health checks. Open [the workflow library](http://localhost:3000) or [API health](http://localhost:3001/health). PostgreSQL listens on localhost port 5433. Set `WEB_PORT`, `API_PORT`, `REDIS_PORT` or `POSTGRES_PORT` in `.env` to override host ports.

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

Use Bun 1.4.2 and Node.js 24. Configure the root `.env` as above. Run the following from the repository root with the web, worker and API containers stopped to free their ports.

```sh
bun install --frozen-lockfile
./scripts/podman.sh up -d --wait postgres redis
bun run dev
```

To run one app at a time, use `bun run dev --filter=@workflow/api` or `bun run dev --filter=@workflow/web`. If changing the local API port, set `API_URL` to match, for example `http://127.0.0.1:4001`. To use a different PostgreSQL instance, set `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, `POSTGRES_DB` and `POSTGRES_PASSWORD`.

## Import existing SQLite workflows

With PostgreSQL running and dependencies installed, run `bun run db:import` at the repository root. The importer reads `apps/api/workflows.sqlite` in read-only mode. To use another file, run `bun run db:import /absolute/path/to/workflows.sqlite`. It preserves workflow IDs, prompts and timestamps, skips IDs already present, and leaves the source file unchanged. SQLite files are excluded from Docker builds.

## Continuous integration

[GitHub Actions](https://github.com/Lexisync-dev/workflow-engine/actions/workflows/ci.yml) runs on pull requests, pushes to `main` and manual dispatch. The [CI workflow](.github/workflows/ci.yml) installs the frozen Bun lockfile, checks workspace boundaries, runs Biome, validates Compose, type-checks all workspaces, tests against fresh PostgreSQL 17 and Redis 7 services and builds all three apps and their container images. No repository secrets are required.

## Git hooks

Run `bun install --frozen-lockfile` at the repository root to activate Husky. Before a commit, Biome checks files selected by Git staging without rewriting them. Before a push, Turborepo runs the workspace type checks. Neither hook needs PostgreSQL. Run `bun run prepare` to reinstall the hooks after changing your Git configuration.

## Checks and production builds

| Command                    | Action                                               |
| -------------------------- | ---------------------------------------------------- |
| `bun run check:boundaries` | Check workspace imports and dependencies             |
| `bun run lint`             | Check formatting, imports, and lint rules with Biome |
| `bun run format`           | Format source files                                  |
| `bun run typecheck`        | Check all workspaces                                 |
| `bun run test`             | Test the engine, FSM, graph, editor, queue and API   |
| `bun run build`            | Build the API, worker and web app                    |
| `bun run start`            | Start all three apps after a successful build        |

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

The API runs pending migrations at startup with schema synchronization disabled. Workflow versions store prompts in connected nodes with JSONB configuration. Runs reference a published version and track attempts per node. Register new migrations in `packages/database/src/options.ts`.

Run `bun run test` with the PostgreSQL service running. Tests create and drop a randomly named database using the configured role, which needs permission to create databases. The default local Compose role has this permission.

See the [TypeORM schema](docs/database/README.md) for the relationship diagram, rollout plan and isolated SQL checks.
