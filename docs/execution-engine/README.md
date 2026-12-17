# Workflow execution

[Run lifecycle and recovery diagrams](mermaind.md)

The [public engine API](../../packages/engine/README.md) supports in-memory execution and a persistent runtime. Both use the same graph validation and scheduling logic.

1. The [execution plan](../../packages/engine/src/planning/execution-plan.ts) validates the graph and resolves each handler. The [scheduler](../../packages/engine/src/planning/scheduler.ts) releases a node once all predecessors have resolved.
2. [Input resolution and routing](../../packages/engine/src/execution) order inputs by graph rank, isolate each invocation and pass values only through emitted output ports. Inactive branches still release downstream dependencies.
3. The [runtime](../../packages/engine/src/core/workflow-runtime.ts) applies FSM transitions through the [store interfaces](../../packages/engine/src/interfaces). The [TypeORM adapter](../../packages/database/src/adapters/typeorm-execution-store.ts) owns transactional writes.
4. On a retry or lease takeover, [recovery](../../packages/engine/src/recovery) reconstructs routing from committed outputs. Interrupted handlers require explicit replay permission. A retry creates a new run. A worker takeover keeps the same run ID.

The [worker bootstrap](../../apps/worker/src/bootstrap.ts) connects the queue processor and periodic recovery scanner. Shutdown stops scans and waits for active work before disconnecting PostgreSQL. The API owns migrations.
