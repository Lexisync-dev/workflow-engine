# Workflow Engine

A TypeScript monorepo for an AI workflow platform. Bun manages the workspaces and runs NestJS. Turborepo coordinates development, builds, tests, and type checks. Next.js runs on Node.js.

| Workspace                                                    | Purpose                                              |
| ------------------------------------------------------------ | ---------------------------------------------------- |
| `apps/web`                                                   | Next.js App Router frontend on port 3000             |
| `apps/api`                                                   | NestJS HTTP API on port 3001                         |
| `apps/worker`                                                | BullMQ processing and interrupted run recovery       |
| `packages/types`                                             | Shared JSON, workflow and lifecycle types            |
| `packages/contracts`                                         | HTTP validation and response types                   |
| `packages/database`                                          | TypeORM entities, migrations and persistence         |
| `packages/node-definitions`                                  | Browser-safe node configuration and ports            |
| [`packages/credentials`](packages/credentials/README.md)     | Encrypted credential storage and rotation            |
| [`packages/triggers`](packages/triggers/README.md)           | Webhook delivery and scheduled runs                  |
| `packages/nodes`                                             | Server handlers and replay policy                    |
| `packages/orchestrator`                                      | Shared execution, handler deadlines and leases       |
| [`packages/logger`](packages/logger/README.md)               | Structured application logs                          |
| [`packages/observability`](packages/observability/README.md) | OpenTelemetry metrics and distributed tracing        |
| `packages/config`                                            | Server environment and connection settings           |
| `packages/ui`                                                | Reusable React components                            |
| `packages/queue`                                             | Job producer, payload and Redis configuration        |
| `tests/integration`                                          | Cross-application tests and fixtures                 |
| [`packages/graph`](packages/graph/README.md)                 | Graph validation, traversal and execution planning   |
| [`packages/engine`](packages/engine/README.md)               | Workflow scheduling, node execution and port routing |
| [`packages/fsm`](packages/fsm/README.md)                     | Workflow run and node attempt state transitions      |

See the [architecture guide](docs/architecture/README.md) for package boundaries and the execution path.

**Upgrading from the prompt-list schema?** Stop the old API and back up PostgreSQL before starting the new API. The [graph migration](docs/database/README.md#upgrade) verifies the conversion and removes the old `steps` column. The HTTP contract stays the same.

See the [development guide](docs/development/README.md) for feature locations and [execution guide](docs/execution-engine/README.md) for scheduling and recovery.

Read the [API guide](apps/api/README.md) for production credentials, Swagger and Compodoc.

## Build and run a workflow

Open the [workflow builder](http://localhost:3000/builder) to edit the sample or start a [new workflow](http://localhost:3000/builder?workflow=new). **Save** persists the draft in PostgreSQL. **Publish** validates and freezes the saved version. For manual and schedule triggers, **Run** queues that version and shows its status, output and steps. **Test** previews manual and schedule workflows when all handlers support preview.

For a [Schedule Trigger](docs/SCHEDULE_TRIGGER.md), select a time zone and frequency, publish and activate. The scheduler runs independently of the browser and worker.

For a **Webhook Trigger**, open **Webhook settings**. Listen for one sample to map fields without running the workflow. Publish and activate the version to accept live events. Follow the [Webhook Trigger guide](docs/WEBHOOK_TRIGGER.md) for GET and POST examples, HTTP Request mapping and troubleshooting.

Choose the **History** tab beside **Execution results** to inspect earlier runs across versions. Select a run and expand a node to compare its routed inputs and recorded outputs. Choose **Rerun** and select **Same input** or **Edit input**, then **Start rerun**. A new run starts at the trigger on the selected run’s published version. An edited JSON object replaces the entire input for that run only. External actions can repeat. For the current queued or running execution, the main **Run** button becomes **Cancel run**. It cancels immediately. You can also select an active run in History and confirm cancellation there. Cancellation stops subsequent steps and discards late outputs. It cannot reverse completed work or external effects. For eligible failures, choose **Retry from failed node**. The worker reuses successful outputs and the original published version and input. Changes to a draft cannot fix an existing run. Temporary tests do not appear in history. Open the folder menu to switch workflows or save a browser copy. Keep secrets out of drafts. The [design system](http://localhost:3000/design-system) previews the shared components. Use [Swagger](http://localhost:3001/docs) in local mode to create, preview, save and publish graphs. The existing `/playground` API routes remain available.

Try the [Order fulfillment starter](http://localhost:3000/builder?workflow=order-starter) from the folder menu. Each copy starts unsaved. It calculates a subtotal in cents, sets shipping to 795 cents below $100 or zero otherwise, adds 350 cents for optional gift wrapping, and flags subtotals of $500 or more for review. Three branches merge into a receipt. The example only calculates and routes data. It never ships or charges an order.

To exercise a different path, replace the trigger input or rerun with this JSON. The expected total is $57.95.

```json
{ "orderId": "ORD-1043", "unitCents": 2500, "quantity": 2, "giftWrap": false }
```

The [history inspector](apps/api/src/modules/executions/queries/run-history.query.ts) reconstructs inputs from the stored run input, immutable trigger settings and successful upstream outputs for the recorded version. Each incoming value shows its source node and port. Only active branches contribute to merges. Viewing history never re-executes handlers.

**Set field** adds or replaces a top-level property. **Condition** routes an object through one of two ports. [Switch](docs/SWITCH.md) sends an object to the first or all matching named outputs, with a fallback. **Merge** combines objects from active branches, with later inputs overwriting earlier fields. Choose one trigger (Manual, Webhook or Schedule). All nodes must be reachable from it.

The [preview endpoint](apps/api/src/modules/executions/playground.controller.ts) accepts up to 40 nodes and 80 edges at `POST /playground/execute`. It validates the graph and runs only the built-in local handlers. Preview records are rolled back in PostgreSQL after execution.

## Execute a published workflow

The direct run API below supports manual and schedule triggers. For a webhook workflow, [send an event to its active URL](docs/WEBHOOK_TRIGGER.md#send-a-request).

Send `POST /playground/versions/:id/runs` with a published version ID. Inspect `GET /playground/runs/:id` with the returned run ID. The [orchestrator](packages/orchestrator/src) coordinates execution for previews, local runs and workers.

| Root environment setting    | Behavior                                                                                                                                |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `EXECUTION_MODE=queue`      | Default. Start PostgreSQL, Redis, the API and the worker.                                                                               |
| `EXECUTION_MODE=in-process` | Start PostgreSQL and the API. The API schedules runs asynchronously and scans for queued or expired playground runs every five seconds. |
| `WORKER_CONCURRENCY=4`      | Maximum concurrent runs per worker or in-process API.                                                                                   |
| `RUN_TIMEOUT_MS=300000`     | Time budget across node handlers per delivery, from 1 to 86400000 ms.                                                                   |

Set the same mode for API and worker. Restart after changes. In in-process mode the queue worker exits cleanly. Compose can still start Redis. For a minimal host setup, start `./scripts/podman.sh up -d --wait postgres` and run `bun run dev --filter=@workflow/api --filter=@workflow/web` with `EXECUTION_MODE=in-process`.

Handlers receive an abort signal on timeout. The engine records a failed attempt. Synchronous JavaScript can block the event loop, and external effects may continue if the handler ignores cancellation. A recovered delivery gets a fresh budget.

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

The [worker](apps/worker/src/main.ts) supports Manual Trigger, Webhook Trigger, Schedule Trigger, Set field, Math, Condition, Switch, Merge, HTTP Request and Output. A manual trigger without configured JSON emits the stored run input. Unsupported kinds, including prompt nodes without a provider, fail plan validation. Register additional trusted handlers in the [handler registry](packages/nodes/src/registry.ts) before dispatching such graphs. Saving, publication and the rollback-only preview work independently of Redis. The scheduler retries unconfirmed delivery for scheduled occurrences.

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

Outside scheduled occurrences, queue mode can require manual redispatch for queued rows that never reached Redis. Neither mode reclaims running rows without a lease. Inspect the [lease fields and attempt history](docs/database/README.md#worker-leases) before intervening.

## Visualize executions

In the builder, open **Logs** beside **History** and select a worker run. The tabs share the selected run. Logs shows the latest 200 matching API and worker entries in chronological order with UTC timestamps. Active runs refresh automatically. Use **Refresh logs** for delayed entries. When logs expire or the store is unavailable, the tab labels saved run and node events separately. The default info level omits successful node debug events. Use History for all recorded attempts and their inputs and outputs.

Open **Traces** beside Logs to compare queue, workflow and node timings for the same run. Each bar starts relative to the first matching span in its trace. Expand a row for the service, outcome, start offset, span ID and attempt number when recorded. The builder displays up to 20 traces with 100 spans each. Use **Refresh traces** if recent spans have not arrived. The bundled Tempo configuration retains traces for 72 hours.

Open **Metrics** to see elapsed time, queue wait and execution time for the selected run. Expand a node to inspect its attempts. Bars compare each node’s combined attempt time with the slowest node. Concurrent work can overlap. Reused outputs from a previous run are excluded. Active runs refresh automatically.

Compose starts the OpenTelemetry Collector, Loki, Prometheus, Tempo and Grafana. Open [Workflow executions](http://localhost:3002/d/workflow-executions/workflow-executions), paste a run ID from the API and select a trace ID to see its waterfall and correlated logs. Read the [local observability guide](packages/observability/README.md) for retention, settings and checks. Grafana listens on loopback on `GRAFANA_PORT` (default 3002). Local development allows anonymous viewing. With `WORKFLOW_ENV=production`, Grafana requires a separate login. Set a unique `GRAFANA_ADMIN_PASSWORD` of at least 32 characters before starting production Compose.

## Run with rootless Podman on Linux

Use Podman, a systemd user session and the Docker Compose v2 or newer CLI plugin. The project script starts the user Podman socket when needed and selects it only for its own commands. Docker Desktop can stay stopped.

On a fresh checkout, copy `.env.example` to `.env` and set a random `POSTGRES_PASSWORD`. Keep the original password when reusing a volume. Run from the repository root.

```sh
bun run podman:up
```

Without Bun, run `./scripts/podman.sh` directly. This builds the API, worker and web targets from [individual Dockerfiles](infrastructure/containers), starts the services in the background and waits for health checks. Open [the web starter](http://localhost:3000), [API health](http://localhost:3001/health) or [Grafana](http://localhost:3002). PostgreSQL listens on localhost port 5433. Set `WEB_PORT`, `API_PORT`, `REDIS_PORT` or `POSTGRES_PORT` in `.env` to override host ports.

| Command                                       | Action                                                                    |
| --------------------------------------------- | ------------------------------------------------------------------------- |
| `bun run podman:local`                        | Switch to local API and web access                                        |
| `bun run podman:production`                   | Require API, web and Grafana authentication                               |
| `bun run podman:ps`                           | Show service status                                                       |
| `bun run podman:logs`                         | Follow logs for all services                                              |
| `./scripts/podman.sh backup`                  | Save a PostgreSQL archive under `backups/` and verify the archive listing |
| `bun run podman:down`                         | Remove project containers and keep the named database volume              |
| `./scripts/podman.sh up -d --no-build --wait` | Start the last built images without rebuilding                            |

Both mode switches reuse the images built by `bun run podman:up`, preserve volumes and save `WORKFLOW_ENV` in `.env` after the services pass their health checks. Refresh the web app after switching. For production, configure distinct `WORKFLOW_TOKEN` and `GRAFANA_ADMIN_PASSWORD` values of at least 32 characters in `.env`. Sign in to the web app as `workflow` using the workflow token as your password.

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
| `bun run test`             | Test the engine, FSM, graph, UI, queue and API       |
| `bun run build`            | Build the API, worker and web app                    |
| `bun run start`            | Start all three apps after a successful build        |

## Data storage

The API runs PostgreSQL migrations at startup. Historical prompt records remain in the database for migration integrity. The workflow library lists active graph workflows. See the [schema and migration guide](docs/database/README.md).
