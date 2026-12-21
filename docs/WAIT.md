# Wait

Wait pauses the entire run when execution reaches it, including other ready branches. It passes its input unchanged to the next node. An inactive branch never starts a timer.

## Try it

1. After rebuilding the services, open the builder and connect Manual trigger → Wait → Output. Find Wait under Flow control.
2. Choose **For a duration** and enter 10 seconds. **Test** validates the graph and passes data through immediately.
3. Save, publish and **Run**. Check the highlighted node and deadline in Execution results and History. The Wait input is visible while suspended. Its attempt starts after resumption.
4. Expect the same run ID to succeed after the deadline and show the original data in Output. Run again and cancel during Wait. The cancelled run stays terminal.

For a fixed deadline choose **Until a date and time**. Use an ISO timestamp with seconds and an explicit zone, such as `2030-01-01T12:00:00Z` or `2030-01-01T17:00:00+05:00`. A past timestamp continues immediately. Durations accept whole seconds, minutes, hours or days from one second through 30 days. Days are 24 hours. The duration limit does not apply to absolute times.

## Contract and timing

The [definition](../packages/node-definitions/src/flow-control/wait.ts) uses kind `wait`, input `in` and output `out`. All four configuration fields are strings. Keep the inactive fields when changing modes.

```json
{ "mode": "duration", "amount": "10", "unit": "seconds", "until": "" }
```

Run status, history summaries and detail return `status: "waiting"` and a `wait` object with `nodeKey` and `resumeAt` (UTC ISO string) during suspension. Existing cancellation routes apply. Duration includes suspended time. Attempt durations exclude the suspension. A rerun evaluates the settings again. Failed-node retries reuse prior successful Wait outputs like other checkpoints.

## How resumption works

- The [runtime](../packages/engine/src/core/workflow-runtime.ts) uses sequential execution for durable waits. Before creating an attempt, it saves the node key, deadline and suspend transition under the run lock. PostgreSQL releases the worker lease in that transaction. The job returns and frees the worker slot.
- In queue mode the [scheduler process](../apps/api/src/scheduler.ts) scans up to 100 due waits per cycle (roughly five seconds) and publishes existing IDs. In-process mode uses the API runner instead. A deadline is the earliest eligible time. Queue load or downtime can delay execution.
- The [store](../packages/database/src/adapters/typeorm-execution-store.ts) checks the database clock and status under a row lock. Only a due claim can resume. Failed publication leaves the row eligible. Early deliveries, duplicate jobs and cancellation races cannot cause a second resume.
- Resume keeps the original start time and recovery budget. The engine restores routing from committed outputs, then prioritizes the paused node. The persisted key survives a crash between resume and the Wait attempt committing. A subsequent Wait replaces it and terminal transitions clear it. Each leased invocation has a fresh execution timeout. Existing rules for ambiguous external effects still apply.

If a run is overdue, check the scheduler, Redis and worker in queue mode or the API runner in in-process mode. Check the status endpoint again before taking action. A rerun creates another invocation and can repeat external effects.

See the [migration](../packages/database/src/migrations/1797550000000-durable-wait.ts) and [integration test](../tests/integration/wait.test.ts). Deploy the migrated API, scheduler and workers together before publishing Wait workflows. Drain active waits before rollback.
