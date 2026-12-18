# Workflow platform architecture

[Service and execution diagrams](mermaind.md)

## From editor to worker

1. The Next.js routes in [web](../../apps/web) compose the workflow library, React Flow editor and execution history. React Flow owns the graph. The session reducer tracks the editor session and the autosave hook coordinates draft writes.
2. [NestJS modules](../../apps/api/src/modules) own workflow definitions, publishing, execution requests, history and node metadata. The API applies database migrations on startup.
3. A durable run references a published version. The API persists the run before scheduling it locally or sending its ID to BullMQ. Redis carries job IDs while PostgreSQL holds inputs, attempts, transitions and outputs.
4. The [worker](../../apps/worker/src) claims the run and manages its lease. The engine uses the graph package to plan work and the FSM to validate state transitions. The database adapter persists progress. Preview runs use the API and the same node handlers.
5. If a worker disappears, recovery uses persisted attempts and the replay policy. Enable replay only for handlers that are safe to repeat after an interruption.

## Choosing a package

| Change                                              | Owner                                                               |
| --------------------------------------------------- | ------------------------------------------------------------------- |
| Shared JSON values, node kinds and lifecycle types  | `@workflow/types`                                                   |
| HTTP request validation and response shapes         | `@workflow/contracts`                                               |
| Editor defaults, configuration validation and ports | `@workflow/node-definitions`                                        |
| Expression syntax, validation and interpolation     | [`@workflow/expressions`](../../packages/expressions/README.md)     |
| Node handlers and replay policy                     | `@workflow/nodes`                                                   |
| Graph algorithms, legal transitions and scheduling  | `@workflow/graph`, `@workflow/fsm`, `@workflow/engine` respectively |
| Execution deadlines, ownership and heartbeat        | `@workflow/orchestrator`                                            |
| Structured JSON logs                                | `@workflow/logger`                                                  |
| OTLP metrics and trace propagation                  | `@workflow/observability`                                           |
| TypeORM entities, migrations and execution store    | `@workflow/database`                                                |
| Server environment and connection settings          | `@workflow/config`                                                  |
| Reusable React components                           | `@workflow/ui`                                                      |
| BullMQ producer, job payload and Redis settings     | `@workflow/queue`                                                   |

When adding a node, update its kind, definition, editor controls and server handler together. Test invalid configurations, output routing, preview and worker execution. Keep credentials and network calls in server code.

## Package boundaries and checks

Use public package entry points and declare direct dependencies with `workspace:*`. Applications may consume packages. Only [integration tests](../../tests/integration) may reach across application source directories. The web app can use types, contracts, graph, expressions, node definitions and UI components. Run `bun run check:boundaries` from the root to check imports and the workspace dependency graph.

Use the [local setup](../../README.md#local-development) to start PostgreSQL and Redis. Run `TEST_REDIS=1 bun run test` to include Redis integration tests. CI also checks formatting, types, Compose configuration and builds.

The [container directory](../../infrastructure/containers) has individual API, worker and web Dockerfiles. The install stage uses workspace manifests. Runtime stages copy the source and tsconfig of each transitive local dependency because Bun resolves the packages' TypeScript entry points directly. If a package needs other runtime assets, add them to [container-files.mjs](../../scripts/container-files.mjs).
