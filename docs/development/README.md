# Developing the platform

[Node development diagram](mermaind.md)

Use the [root setup guide](../../README.md#local-development) to configure Bun, Node.js, PostgreSQL and Redis. Start the API first on an empty database. It applies migrations before workers process runs.

## Finding code

| Task                                         | Starting point                                                                                                                                     |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Change a draft or publication rule           | [Workflow services](../../apps/api/src/modules/workflows/services)                                                                                 |
| Update history, retry, rerun or cancellation | [Execution services](../../apps/api/src/modules/executions/services)                                                                               |
| Change the editor or its local draft         | [Editor hooks](../../apps/web/features/workflow-editor/hooks) and [session reducer](../../apps/web/features/workflow-editor/store/editor.store.ts) |
| Change run polling or history selection      | [Execution hooks](../../apps/web/features/executions/hooks)                                                                                        |
| Inspect leases and interrupted jobs          | [Worker recovery](../../apps/worker/src/recovery)                                                                                                  |
| Change compiler defaults                     | [Shared TypeScript settings](../../tooling/typescript)                                                                                             |

Open [/workflows](http://localhost:3000/workflows) to find saved graphs. A workflow has a direct editor URL at `/workflows/<workflowId>` and a history URL at `/workflows/<workflowId>/executions`. The general [/playground](http://localhost:3000/playground) has its own browser draft. The site root opens the saved graph library.

## Adding a node

1. Add the kind to [the domain model](../../packages/types/src/workflow/node.ts). Create a definition in the appropriate category under [node-definitions](../../packages/node-definitions/src). Include its version, ports, default strings, form properties and validation. Register it in [the definition registry](../../packages/node-definitions/src/core/registry.ts).
2. Map the icon in [the web catalog](../../apps/web/lib/node-catalog.ts). The inspector generates its fields from the property descriptors. The API exposes serializable metadata at `GET /api/v1/nodes` and `GET /api/v1/nodes/<type>`.
3. Implement the executor under [nodes](../../packages/nodes/src) and register it in [the handler registry](../../packages/nodes/src/registry.ts). Review preview, retry and recovery separately. A rolled-back database transaction cannot undo an external side effect.
4. Test default settings, validation, routing and repeated execution. Definition versions are metadata today. Before changing published behavior, add persisted version selection and a compatible executor.

## Verification

Run `bun run check:boundaries`, `bun run lint`, `bun run typecheck`, `TEST_REDIS=1 bun run test` and `bun run build`. Use a dedicated test Redis instance for integration tests. The [database fixture](../../tests/integration/fixtures/database.ts) manages the PostgreSQL test database.

Each [container file](../../infrastructure/containers) builds from the repository root. Keep its install stages consistent with the other images so Podman can reuse layers. Run `bun run podman:up` to rebuild and start the stack.
