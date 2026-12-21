# @workflow/engine

Run directed workflows with registered node handlers. The package uses `@workflow/graph` for planning and `@workflow/fsm` for run and attempt transitions. It runs independently of NestJS and PostgreSQL.

```ts
import { WorkflowEngine } from "@workflow/engine";

const engine = new WorkflowEngine(
  [
    {
      nodeKey: "start",
      kind: "manual",
      config: {},
      outgoing: [{ sourcePort: "out", targetKey: "result", targetPort: "in" }],
    },
    { nodeKey: "result", kind: "output", config: {}, outgoing: [] },
  ],
  {
    manual: ({ input }) => ({ out: input }),
    output: ({ inputs }) => ({ out: inputs[0].value }),
  },
);

for await (const event of engine.execute("run-1", { total: 12 })) {
  if (event.status === "succeeded" && event.runOutput) {
    console.log(event.runOutput); // { result: { out: { total: 12 } } }
  }
}
```

Construction validates every node and edge before execution. A handler receives the run ID, node key, configuration, initial JSON input and incoming values with source IDs and target ports. Return a JSON object keyed by output port. Omit a port to skip that branch. All roots start, and each active node executes once in topological order.

Each node emits `running` before the handler executes and then `succeeded` or `failed`. The final successful event includes `runOutput` keyed by executed leaf. The generator returns the terminal run record when drained. Stopping iteration prevents new handlers from starting. Handlers already in progress may finish.

## Parallel execution

Pass `{ maxConcurrency: 4 }` as the third argument to either `engine.execute(runId, input, options)` or `runtime.execute(runId, handlers, options)`. The limit is a positive safe integer per run and defaults to 1. It bounds overlapping asynchronous handlers, including retries.

Ready nodes fill available slots without waiting for unrelated branches. A join waits until every parent has succeeded or been skipped. Its inputs follow the plan’s topological order, then the source’s outgoing edge order, even when handlers finish out of order. Nodes with no active incoming ports are skipped unless they are roots.

An exhausted failure stops new scheduling. The persistent runtime cancels outstanding attempts in the same transaction that fails the run. Already started handlers may still have external effects, but the runtime discards late results.

## Persistent execution

`WorkflowRuntime` drives the same scheduler and FSM using an [ExecutionStore](src/interfaces/execution-store.ts). In NestJS, inject `ExecutionEngineService`, which binds the runtime to the [TypeORM store](../database/src/adapters/typeorm-execution-store.ts). Other workers can supply their own store.

```ts
import { WorkflowRuntime } from "@workflow/engine";

const runtime = new WorkflowRuntime(store);
const queued = await runtime.enqueue(versionId, input);
const finished = await runtime.execute(queued.id, handlers, { maxAttempts: 2 });
```

- The store serializes transactions per run. The runtime claims a queued run and validates the published graph before starting any handlers. A second claim fails through the FSM unless the store explicitly authorizes a recovery after fencing the old owner.
- A handler runs outside the engine's write transactions. The engine saves its final attempt, run result and history together. Persistence errors propagate to the worker.
- `maxAttempts` defaults to 1. A higher value retries a failed node immediately with a fresh copy of its original inputs. The handler receives a one-based `attempt` number. Only enable retries for idempotent handlers. Exhausting the limit fails the run.
- A sequential runtime can supply `suspendUntil` with a durable store. A future deadline returns a waiting run before opening the attempt. The store must support locked due claims and checkpoint restoration. See [Wait](../../docs/WAIT.md).
- Call `runtime.cancel(runId)` from another request or worker. It cancels the queued, waiting or running workflow and closes active attempts atomically. A handler already in progress can still complete external actions. Its late result is discarded.
- The [playground](../../apps/api/src/modules/workflows/workflow.validation.ts) supplies its own handlers. It runs in a rollback-only preview transaction.

Run `bun run test --filter=@workflow/engine` from the repository root.

## Resuming a run

A store may supply `RunTransaction.recovery` during a claim only after acquiring exclusive ownership of an expired run. It must reject writes from former owners. The engine rebuilds port routing from successful attempts, closes interrupted attempts and preserves per-node attempt numbering. Recovery gets a fresh handler retry budget. Replaying an interrupted handler requires an explicitly approved node kind. An invalid checkpoint, exhausted recovery budget or unsafe replay fails the run.

The [orchestrator](../orchestrator/src/lease.ts) renews leases for both delivery modes. The API scans PostgreSQL in in-process mode. The [worker scanner](../../apps/worker/src/recovery/recovery-scanner.ts) schedules recovery in queue mode. Preview runs use a rollback transaction without a lease.
