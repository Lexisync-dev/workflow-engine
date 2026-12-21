# @workflow/fsm

A dependency-free TypeScript finite state machine for workflow runs and node attempts. Add `"@workflow/fsm": "workspace:*"` to a workspace's dependencies and run `bun install` at the repository root.

## Execution rules

| Current state | Event   | Next state | Applies to      |
| ------------- | ------- | ---------- | --------------- |
| queued        | start   | running    | Run             |
| queued        | cancel  | cancelled  | Run             |
| running       | suspend | waiting    | Run             |
| waiting       | resume  | running    | Run             |
| waiting       | cancel  | cancelled  | Run             |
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

The [engine runtime](../engine/src/core/workflow-runtime.ts) applies the run and attempt FSMs. It decides when to start, retry, cancel or finish work. The [TypeORM store](../database/src/adapters/typeorm-execution-store.ts) locks the run and saves the state and history in a single transaction. Direct SQL and repository updates bypass those rules.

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
