# Schedule Trigger

Use **Schedule Trigger** to start a workflow on a calendar schedule. The scheduler is a separate Bun process. It checks PostgreSQL for due work, creates runs and submits their IDs to BullMQ. Workers execute the graph. Closing the builder does not stop a schedule.

## Try a one-minute workflow

1. Start the [Podman stack](../README.md#run-with-rootless-podman-on-linux) with the updated images. For host development, start the API first so it applies migrations, then run `bun run --cwd apps/api scheduler` alongside the worker. Use the same database, Redis and execution mode for all processes. Run one scheduler per environment.
2. In a [new workflow](http://127.0.0.1:3000/builder?workflow=new), select the manual trigger. Change **Trigger type** to **Schedule Trigger** and connect **Output**. Each graph has exactly one trigger.
3. Choose **Every minute** and a time zone. The preview shows the next five times for the current editor settings. **Test** runs a temporary preview for compatible graphs. Graphs containing HTTP Request need a published run.
4. **Save** and **Publish**. **Run** starts a real one-off execution, even while the schedule is inactive. It can call external services.
5. In the trigger inspector, choose **Activate schedule v1**. The first occurrence is the next matching minute. Check **Next due**, then refresh **History** and expand the trigger. **Last scheduled** is the intended time of the most recent admitted occurrence. **Last started** appears once execution begins. These live timestamps use UTC.
6. **Deactivate schedule** when done. This prevents new scheduled runs. Cancel already queued or running work separately in History.

Changing a draft or publishing v2 leaves v1 active. Activate the latest published version explicitly to switch. Deactivate a live webhook before activating a schedule on that workflow, and vice versa.

## Configure the clock

The [shared definition](../packages/node-definitions/src/triggers/schedule.ts) stores `cron` and `timezone`. Presets generate the same five numeric fields as **Custom cron**. The fields are minute, hour, day of month, month and weekday. Use a named time zone such as `Asia/Karachi`. Intervals align to the calendar.

| Cron           | Local time                       |
| -------------- | -------------------------------- |
| `*/15 * * * *` | Every quarter hour               |
| `0 */2 * * *`  | Every even hour, on the hour     |
| `30 8 * * 1-5` | Weekdays at 08:30                |
| `0 9 1 * *`    | First day of each month at 09:00 |

There is no seconds field. Croner resolves daylight saving changes. For example, in New York a missing 02:30 in spring shifts to 03:30 and the repeated 01:30 in autumn runs once. The [clock tests](../packages/triggers/tests/schedule.test.mjs) cover both transitions. Use UTC for a fixed clock without seasonal changes.

## Use the event

The trigger emits one object on `out`. Use `{{ $json.scheduledAt }}` in a downstream expression. This UTC example corresponds to Monday at 09:00 in Karachi.

```json
{
  "scheduledAt": "2026-12-21T04:00:00.000Z",
  "timezone": "Asia/Karachi",
  "cron": "0 9 * * 1-5",
  "mode": "scheduled"
}
```

For `manual` and `preview` modes the timestamp is the time of the request. Neither advances the schedule. A history rerun reuses the original input unless you override it.

## Operate and recover

The [scheduler process](../apps/api/src/scheduler.ts) uses the API image with command `bun dist/scheduler.js`. The API owns migrations. The scheduler polls in batches of 100 with a five-second pause between passes. In `in-process` mode the API's local runner picks up persisted runs without BullMQ.

The [schedule service](../packages/triggers/src/schedules.ts) locks the workflow and rechecks the active version and due time. A single transaction writes the queued run, its unique workflow and occurrence pair, and the next due time. After downtime the scheduler admits **one** run for the earliest missed time and advances to the first future match. Previously committed runs remain eligible for delivery. Slow workflows can overlap.

If Redis is unavailable, the scheduler retries unconfirmed dispatches using the same run ID. Acknowledged jobs subsequently lost from Redis still require manual recovery. External effects can repeat. Check an external service before rerunning a failed action.

- If **Next due** is past and no run appears, check `./scripts/podman.sh ps` and `./scripts/podman.sh logs scheduler`. Confirm activation and database connectivity.
- If a run stays queued, inspect Redis and worker health. Check the [delivery guide](../README.md#distributed-execution-with-bullmq) before redispatching.
- For conflicts, refresh the workflow and check the active version. See the [API contract](../apps/api/README.md#schedule-trigger).
