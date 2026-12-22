# Project context

[Resume work](HANDOFF.md) · [System and contracts](ARCHITECTURE.md) · [Delivery status](PROGRESS.md) · [Decisions](DECISIONS.md) · [Next work](ROADMAP.md)

## Product and user expectations

Build an n8n-like visual automation platform. A user connects nodes, tests locally, saves a draft, publishes an immutable graph and runs it on a worker. They can inspect past inputs, outputs, failures, logs and traces, then retry, cancel or rerun when appropriate. AI is a future integration. The retired prompt-list CRUD model is historical migration context only.

The current target is a single workspace. Local development should open without sign-in. Production mode requires credentials and keeps administrative dashboards private. Keep native execution diagnostics available to users. Defer scaling infrastructure until requested. Prefer incremental changes with working vertical slices and verifiable tests. The team commonly works on a feature branch, tests with Podman, then requests commits, pushes and a return to main separately.

[Wait](WAIT.md) uses the existing scheduler and workers in queue mode. In-process execution resumes due waits inside the API. Use Run to exercise durable delays. Test passes through immediately.

[Error handling](../packages/errors/README.md) uses optional node settings and the same scheduler for delayed retries. The new workspace requires a Bun install after changing branches. No additional migration is required.

[Error Trigger](ERROR_TRIGGER.md) requires the error handler migration and an active published handler. The scheduler delivers queued error runs in queue mode.

[Respond to Webhook](WEBHOOK_TRIGGER.md#respond-to-webhook) uses the existing worker and committed node attempts. Active versions without this node still acknowledge immediately. No schema change is needed.

## Workstation setup

Run commands from the repository root. [Root scripts](../package.json) pin Bun 1.4.2. CI uses Node 24, PostgreSQL 17 and Redis 7. Install with `bun install --frozen-lockfile`. For a fresh environment only, copy the tracked [example](../.env.example) to an ignored root `.env` if missing and privately set a random `POSTGRES_PASSWORD`. Reuse the existing password for an existing PostgreSQL volume. Do not source or print the whole file.

| Task                                         | Command or location                                                                         |
| -------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Build and start all local services           | `bun run podman:up`                                                                         |
| Inspect or follow                            | `bun run podman:ps`, `bun run podman:logs`                                                  |
| Stop and keep named data                     | `bun run podman:down`                                                                       |
| Verify a private PostgreSQL archive          | `./scripts/podman.sh backup` creates and checks a dump under ignored `backups/`             |
| Reuse last images in a different access mode | `bun run podman:local` or `bun run podman:production`                                       |
| Start only database and broker               | `./scripts/podman.sh up -d postgres redis`                                                  |
| Host processes in separate terminals         | `bun run --cwd apps/api dev`, `bun run --cwd apps/web dev`, `bun run worker` for queue mode |
| Docker alternative                           | `docker compose up -d --build` with the same [manifest](../compose.yaml)                    |

Rootless Linux Podman uses the user systemd socket and Compose provider through [the launcher](../scripts/podman.sh). Host processes need connection variables for host ports. Avoid competing processes on the same ports or duplicate scanners during tests. The API starts migrations before workers connect. Use `EXECUTION_MODE=in-process` for a host API with PostgreSQL alone. The web UI still needs its server. Compose defines the full stack even when execution mode changes.

**Mode selection.** Access mode and execution mode are independent. [Mode commands](../scripts/podman-mode.mjs) supply `WORKFLOW_ENV` to Compose, reuse already built images, wait for health and persist the mode to `.env` on success. They do not rebuild source or generate credentials. If startup fails, check actual containers before assuming anything about their mode. An unchanged file does not roll back a partial restart. Refresh the browser after mode or image changes.

**Production-mode rehearsal.** Set separate `WORKFLOW_TOKEN` and `GRAFANA_ADMIN_PASSWORD` privately. The API accepts 32–256 printable non-space ASCII characters for workflow tokens. Optional `WORKFLOW_READ_TOKEN` must differ. Grafana requires at least 32 characters and initializes its own admin account once. See [access details](../apps/api/README.md#environment-and-access) and [Grafana administration](../packages/observability/README.md#production-access). Never use the Grafana password for the web app. Use HTTPS for deployment. A local mode switch does not provide multi-user isolation.

## Local entry points

- [Group By, Flatten, Date & Time and Text](TRANSFORMATIONS.md) run locally on the worker and in previews.
- [Join](JOIN.md) matches two collections by key. See [named input ports](../packages/node-definitions/readme.md#input-ports) before extending multi-input workflows.
- [Append Collections](../packages/items/README.md#try-append-collections) stacks active collections with fresh indexes. Merge continues to combine object fields.
- [Loop Over Items](LOOP_OVER_ITEMS.md) batches local transformations. Run the API migration before testing with workers.
- [Aggregate](../packages/items/README.md#try-aggregate) creates a fresh collection of summaries. Summary indexes start at zero.
- [Remove Duplicates](../packages/items/README.md#try-remove-duplicates) compares JSON values or selected fields within one collection.
- [Limit](../packages/items/README.md#try-limit) retains the first or last items in the current collection order.
- [Sort](../packages/items/README.md#try-sort) accepts reordered collections. Source indexes identify original items even after filtering and sorting.
- [Filter](../packages/conditions/README.md) keeps collection items using all or any condition. Item references are scoped to Filter.
- [Split Out](../packages/items/README.md) creates a bounded collection from an array. Each downstream node receives the whole collection once.
- [Switch](SWITCH.md) uses configuration-driven output IDs. Resolve ports from the actual node settings when validating wires or displaying branches.
- [Schedule Trigger](SCHEDULE_TRIGGER.md) uses a separate scheduler process from the API image. Start it after migrations. The worker still executes scheduled graphs.
- [Webhook Trigger](WEBHOOK_TRIGGER.md) uses a dedicated webhook secret. Listen on a saved draft to capture one event. Activate a published version for worker delivery. The API generates local URLs using its loopback port unless `WORKFLOW_WEBHOOK_BASE_URL` is configured. Keep the open local environment private.

- [HTTP Request](../packages/nodes/readme.md#http-request) needs operator-approved targets on the API and worker. The default list is empty. Use a synthetic loopback server for tests and verify that revoked credentials cannot dispatch.

- [Credentials](http://localhost:3000/credentials) lists workspace metadata. Follow [key setup and rotation](../packages/credentials/README.md) before trying synthetic writes. For vault changes run `bun run --cwd packages/credentials test` and the credential integration test against isolated PostgreSQL. Verify the management UI with storage disabled and enabled.

- [Workflow builder](http://localhost:3000/builder) supports server drafts, publication, temporary previews and worker runs. Use the folder menu to open workflows and the **History** tab next to **Execution results** to inspect node inputs and outputs across published versions. Browse the [UI kit](http://localhost:3000/design-system) separately.
- [Health](http://localhost:3001/health) checks PostgreSQL connectivity. It cannot prove Redis dispatch, worker processing or telemetry delivery. [Swagger](http://localhost:3001/docs) and [OpenAPI](http://localhost:3001/docs/openapi.json) are local only. Generate ignored Compodoc output with `bun run --cwd apps/api docs`.
- [Grafana](http://localhost:3002) is a loopback viewer in local mode. PostgreSQL defaults to host 5433 and Redis to 6379. Internal hosts and ports differ. Inspect [Compose](../compose.yaml) for overrides and networks.

## Verification matrix

Mirror [CI](../.github/workflows/ci.yml) for code changes. It runs on main pushes, pull requests and manual dispatch. Husky checks staged files before commit and runs the workspace typecheck before push. Hooks alone do not cover integration or images.

1. Install with the frozen lockfile. Run `bun run check:boundaries`, `bun run lint`, `docker compose config --quiet` or local `./scripts/podman.sh config -q`, then `bun run typecheck`. Plain Compose config can print resolved secrets.
2. Run focused tests first, for example `bun run --cwd packages/expressions test` and `bun run --cwd apps/api test`. For the full suite configure a **test** PostgreSQL connection with permission to create databases. The [fixture](../tests/integration/fixtures/database.ts) creates and drops a uniquely named test database. Point `REDIS_HOST` and `REDIS_PORT` at a dedicated disposable Redis before `TEST_REDIS=1 bun run test`. Without the flag Redis-specific tests can be skipped.
3. Database changes require `sh docs/database/verify.sh` for fresh and historical migrations, constraints and mapped columns. See [schema verification](database/fix.md). API changes require DTO, permission, error, HTTP and contract checks. Compare OpenAPI paths and schemas. UI changes require a real browser pass including reload and error states.
4. Run `bun run build` and, for packaging changes, `docker compose build api worker web` or validate rebuilt Podman services. Turbo can replay cached output. For critical failures rerun the affected suite directly.
5. For dispatch or engine changes test preview, publish, worker completion, inactive branches, failure, cancellation, retries, rerun and recovery as relevant. Use synthetic data. Preview rolls back, while publishing a test workflow persists it. Check local telemetry with `bun scripts/check-observability.mjs` and optionally a recent run UUID. Never paste unrestricted logs into handoff notes.
6. For documentation-only work, verify relative links, cited source paths, commands, migration counts and routes, run Biome on changed files and check the Git diff. State explicitly if runtime tests were historical.
