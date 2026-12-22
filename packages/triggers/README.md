# @workflow/triggers

[Error Trigger](../../docs/ERROR_TRIGGER.md) binds a published handler to a source workflow and redispatches pending failure runs.

Server-side webhook activation, sample capture and durable event admission for the single workspace. The [controller](../../apps/api/src/modules/webhooks/webhooks.controller.ts) handles HTTP and dispatch. The [service](src/webhooks.ts) stores the run and event together. A webhook execution uses the normal worker, execution history, cancellation and rerun paths.

## Try a webhook

Follow the [Webhook Trigger guide](../../docs/WEBHOOK_TRIGGER.md) for a minimal workflow, runnable GET and POST requests, the normalized event, mapping to HTTP Request and troubleshooting.

## API and delivery semantics

```mermaid
sequenceDiagram
    participant S as Sender
    participant A as API
    participant P as PostgreSQL
    participant Q as BullMQ
    participant W as Worker
    S->>A: GET or POST with webhook secret
    A->>P: Lock workflow and resolve listener or active version
    A->>A: Verify method and secret, normalize event
    alt Test listener
        A->>P: Save one sample and commit
        A-->>S: 202 captured
    else Live endpoint
        A->>P: Commit run and event together or find matching run
        opt Run is queued
            A->>Q: Dispatch run ID
            Q-->>W: Deliver job
        end
        A-->>S: 202 runId and duplicate flag
        W->>P: Record execution and node attempts under lease
    end
```

This diagram shows accepted deliveries. The API does not wait for worker completion. A duplicate of a running or finished run returns the original ID without starting another worker job.

### Manage a workflow

Use `GET /playground/workflows/:id/webhook` for status and `POST` on the same path for a change. Both return HTTP 200 with the [status object](../contracts/src/webhooks.ts). Production requires platform read access for GET and write access for POST. Local management is open.

| Nullable status fields               | Meaning                                                                                            |
| ------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `liveUrl`                            | Stable URL for the workflow's trigger. A URL alone does not imply activation.                      |
| `activeVersionId`, `activeVersionNo` | Published version serving live traffic, or null when inactive.                                     |
| `testUrl`, `expiresAt`               | Listener for the current revision and its ISO expiry time. A URL may remain visible after capture. |
| `sample`                             | Captured event while the listener is current. Once populated, the URL rejects another delivery.    |

Send exactly three fields. For example, to start listening on revision 4 with no active version, send `{"action":"listen","revision":4,"activeVersionId":null}`. Use the saved workflow's positive `revision`, which can change on save or publish, and the UUID or null observed in webhook status. Never substitute a version number for the revision. A stale revision or active ID returns 409. Refresh both before retrying.

| `action`     | Effect                                                                                        |
| ------------ | --------------------------------------------------------------------------------------------- |
| `listen`     | Replace any listener and sample with a new five-minute listener on the latest saved revision. |
| `stop`       | Clear the listener and sample. Live traffic continues.                                        |
| `activate`   | Point live traffic at the latest saved version. It must already be published.                 |
| `deactivate` | Clear the active version. Existing runs, history and the test listener remain.                |

Listening and activation require a Webhook Trigger with an active `webhook` credential. The version pins the method and credential ID. Replacing a secret changes the accepted value immediately. Saving or publishing invalidates the previous revision's test listener and leaves the live version unchanged. Every minute the API clears expired samples from `workflow_triggers`.

### Receive events

The table shows the default acknowledgement. A live [Respond to Webhook](../../docs/WEBHOOK_TRIGGER.md#respond-to-webhook) workflow can reply with its committed node output. The [bounded waiter](src/webhook-replies.ts) polls after admission without holding the transaction open.

Use the configured GET or POST method. Both routes require `X-Webhook-Secret` in every environment. A platform bearer token cannot replace it. Use a dedicated random secret of 32–4096 printable non-space ASCII characters. See [credential storage](../credentials/README.md#inbound-webhooks).

| Route                        | Successful response                        | Effect                                                                      |
| ---------------------------- | ------------------------------------------ | --------------------------------------------------------------------------- |
| `/webhooks/test/:listenerId` | 202 `{"captured":true}`                    | Store one sample. No run or event ID reservation.                           |
| `/webhooks/live/:triggerId`  | 202 `{"runId":"<uuid>","duplicate":false}` | Queue the activated version. Matching redeliveries return `duplicate:true`. |

The [controller](../../apps/api/src/modules/webhooks/webhooks.controller.ts) accepts webhook events independently of the manual run endpoints. Trying to start a webhook version directly with `POST /playground/versions/:id/runs` returns 409. Temporary graph execution through `POST /playground/execute` returns 400 for webhook graphs.

## Request limits

The [event normalizer](src/event.ts) constructs the [trigger output](../../docs/WEBHOOK_TRIGGER.md#map-the-payload) before storage.

- **Event ID**. Send `X-Event-Id` on every live request. Use 1–128 ASCII letters, digits or characters from `_.:-`. Omit it on test requests to get an empty `eventId`.
- **Headers**. A valid `X-Request-Id` follows the same character and length rules. Invalid request IDs are omitted. Only this optional field and the normalized POST content type enter `headers`.
- **Body**. POST requires an `application/json` object. GET takes no body and produces `body: {}`.
- **Query**. Supply up to 40 distinct keys of 1–64 ASCII letters, digits, underscores or hyphens. Each value must be a single string of at most 2,048 UTF-16 code units. Keys matching `authorization`, `cookie`, `password`, `secret`, `token`, `api[-_]?key`, `access[-_]?token` or `x-webhook-secret` are rejected case-insensitively.
- **Size and structure**. The API's JSON parser first applies a 256 KiB limit. The serialized normalized event, including metadata, must fit in 65,536 UTF-8 bytes. Shared JSON validation limits depth to 12 including the envelope and rejects NULs, unpaired surrogates and non-finite numbers.
- **Sensitive data**. The normalizer rejects a copy of the webhook secret in the serialized event. Other sensitive data can still be stored. Workspace readers can see samples and run history.

## Deduplication and recovery

The [transaction](src/webhooks.ts) locks the workflow, rechecks the trigger and verifies the current method and credential before looking up an event. The [schema](../database/src/migrations/1797520000000-webhooks.ts) keeps one stable trigger per workflow. The key `(trigger_id, event_id)` in `workflow_trigger_events` spans version changes. Each entry references one unique run.

1. On first delivery, the transaction creates a queued run with the activated version, normalized input and `useRunInput: true`. It inserts the event mapping in the same commit.
2. A matching method, query and body return the original run ID. A changed request ID is ignored and history retains the original headers. Reusing an ID with different input returns 409 once the request passes the current endpoint checks.
3. Dispatch happens after commit. A 503 or lost response can leave a stored run. Retry with the same ID and input. A queued run is eligible for dispatch again. Worker leases and the FSM protect claims, but external operations can still repeat.
4. Redelivering a failed event returns the existing failure's run ID. An explicit History rerun creates a new execution on the original version. Check downstream effects before rerunning.

See the [normalization tests](tests/event.test.mjs) and [API and persistence tests](../../tests/integration/webhooks.test.ts).

## Deployment

Only the API needs `WORKFLOW_WEBHOOK_BASE_URL`. In production, set an HTTPS base such as `https://hooks.example.com/api` including any reverse proxy path prefix. Omit credentials, query strings and fragments. Route that prefix to the API so `/api/webhooks/live/:triggerId` reaches `/webhooks/live/:triggerId`. Without this setting production returns relative paths. Local mode defaults to the loopback API port. Override it when the exposed port differs. The ingress handler never derives URLs from caller-supplied host headers.

Use TLS, apply ingress rate limits and disable request body and secret header logging at the proxy. Expose only the intended routes. Local platform management is open by design. Never expose the local API publicly. This first implementation uses shared-secret header verification. Provider-specific signatures, scheduled triggers, automatic reconciliation of queued events and event retention policy are future work. See [OWASP REST security guidance](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html).

## Schedule Trigger

The [schedule guide](../../docs/SCHEDULE_TRIGGER.md) covers the separate Bun process, time zones, input shape, activation and missed occurrences. [Schedules](src/schedules.ts) coordinates persistence and accepts a dispatch callback. The [entry point](../../apps/api/src/scheduler.ts) owns polling, shutdown and queue connections.
