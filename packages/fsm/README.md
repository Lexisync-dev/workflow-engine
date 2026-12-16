# @workflow/fsm

A dependency-free TypeScript finite state machine for workflow runs and node attempts. Add `"@workflow/fsm": "workspace:*"` to a workspace's dependencies and run `bun install` at the repository root.

## Execution rules

| Current state | Event   | Next state | Applies to      |
| ------------- | ------- | ---------- | --------------- |
| queued        | start   | running    | Run             |
| queued        | cancel  | cancelled  | Run             |
| running       | succeed | succeeded  | Run and attempt |
| running       | fail    | failed     | Run and attempt |
| running       | cancel  | cancelled  | Run and attempt |

A run starts queued. A node attempt starts running. Success, failure and cancellation are terminal. A retry creates a new attempt number while the workflow run is still active. Cancelling a queued run sets its finish time and leaves its start time empty.

```ts
import { runMachine, transitionRun } from "@workflow/fsm";

const queued = {
  status: runMachine.initial,
  queuedAt: new Date(0),
  startedAt: null,
  finishedAt: null,
};

const active = transitionRun(queued, "start", new Date(100));
runMachine.events(active.status); // ["succeed", "fail", "cancel"]
const done = transitionRun(active, "succeed", new Date(200));
runMachine.isTerminal(done.status); // true
runMachine.can(done.status, "start"); // false
```

Use `runMachine` or `attemptMachine` to inspect allowed events. The `transition(state, event)` method returns the next status or throws `InvalidTransitionError`. The pure helpers `transitionRun` and `transitionAttempt` also validate timestamps and return fresh lifecycle fields. Supply the event time explicitly for reproducible tests.

## Persistence

For workflow runs, use [RunTransitionsService](../../apps/api/src/workflows/run-transitions.service.ts) in NestJS. Its `transition(runId, event, metadata?, at?)` method locks the run and saves the change and history entry together. Saving a run directly bypasses history. For node attempts, load the `NodeAttemptEntity` with a write lock, call `applyEvent(event, at)` and save it in the same transaction.

The graph package determines which steps are ready. The FSM validates the lifecycle of each record. The [NestJS execution engine](../../apps/api/src/workflows/execution-engine.service.ts) claims queued runs, invokes a supplied node handler and commits the final attempt and run outcome together.

## Custom machines

```ts
import { createMachine } from "@workflow/fsm";

const publication = createMachine<"draft" | "published", "publish">("draft", {
  draft: { publish: "published" },
  published: {},
});
publication.transition("draft", "publish"); // "published"
```

The factory snapshots the transition table and checks the initial state and targets. Each caller owns its state, so independent runs can share a machine.

Run `bun run test --filter=@workflow/fsm` without a database. The API integration tests also verify transitions against PostgreSQL.
