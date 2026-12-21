# @workflow/triggers

Server-side webhook activation, sample capture and durable event admission for the single workspace. The [controller](../../apps/api/src/modules/webhooks/webhooks.controller.ts) handles HTTP and dispatch. The [service](src/webhooks.ts) stores the run and event together. A webhook execution uses the normal worker, execution history, cancellation and rerun paths.

## Try a webhook

1. Enable [credential storage](../credentials/README.md). In **Credentials**, create a **Webhook secret** with a dedicated random value of 32–4096 printable non-space ASCII characters. Retain the value in the sending system. The builder cannot reveal it.
2. Open a new workflow. Select its manual trigger, then change **Trigger type** to **Webhook Trigger**. This preserves the node ID and connections and replaces the trigger settings. Select POST and the webhook secret. Connect an Output node and save.
3. Choose **Listen for test event** in the inspector and copy the Test URL. Send one synthetic event. The sample appears in the inspector without starting a run. **Use for previews** copies that sample into expression preview memory. **Clear sample** clears the server capture. A new listener, a workflow revision change or the five-minute expiry invalidates the old test URL.
4. Publish, then **Activate** the version. Copy the Production URL and send another event. Check **History** for the run. **Webhook settings** opens the inspector in place of the ordinary Run button. Publishing a newer version does not move the active endpoint. Activate that version explicitly to switch, or deactivate to stop new deliveries.

The following example reads the URL and secret from the sender's environment without printing the secret. Use a new event ID for each distinct event and reuse it for retries.

```sh
bun -e '
const {WEBHOOK_URL, WEBHOOK_SECRET, EVENT_ID} = process.env;
if (!WEBHOOK_URL || !WEBHOOK_SECRET || !EVENT_ID) throw Error("Missing sender configuration");
const response = await fetch(WEBHOOK_URL, {
  method: "POST", redirect: "error",
  headers: {"Content-Type":"application/json","X-Webhook-Secret":WEBHOOK_SECRET,"X-Event-Id":EVENT_ID},
  body: JSON.stringify({quantity:3,unitPrice:25})
});
console.log(response.status);
'
```

For a downstream [HTTP Request](../nodes/readme.md#http-request), set the request body to Expression and enter `{{ $json.body }}`. Choose a separately approved outbound credential. For a GET trigger, send the same authentication and event ID headers with a query string and no body. Reference `{{ $json.query.item }}` in a downstream node.

## API and delivery semantics

- The management route is `/playground/workflows/:id/webhook`. GET returns current activation and listener state. POST accepts `{action,revision,activeVersionId}`. Use the latest saved workflow revision and the observed active version UUID or null. Actions are `listen`, `stop`, `activate` and `deactivate`. A stale revision or activation returns 409. Production requires platform read access for GET and write access for POST.
- GET and POST on `/webhooks/test/:listenerId` and `/webhooks/live/:triggerId` require the matching `X-Webhook-Secret` in every mode. These routes authenticate independently of platform tokens. Use the method selected in the saved node. Production URL means the active endpoint even during local development. The trigger ID is stable across versions. Test IDs are random, short-lived and single use.
- Live requests require `X-Event-Id` with 1–128 ASCII letters, digits, periods, underscores, colons or hyphens. Test requests may omit it. A matching redelivery returns the same run ID. Changing the body, method or query for an existing event ID returns 409. A changed request ID alone does not create another run. Event IDs are scoped to the trigger across activations.
- Successful test requests return 202 with `{captured:true}`. Live requests return 202 with `{runId,duplicate}` after dispatch or recognition of an existing run. A 503 can mean that the run was stored but dispatch was unconfirmed. Redeliver with the same event ID and input. A queued run can be dispatched again. The lease and FSM protect against duplicate claims. This cannot guarantee exactly-once external effects.
- POST requires an application/json object. The normalized event contains `method`, `eventId`, `query`, `body` and `headers`. Only a normalized JSON content type and a bounded X-Request-Id are copied. The event is limited to 64 KiB and shared JSON depth limits. Up to 40 single-valued query fields are allowed. Never send credentials in the query string or body. Event data persists in history and is visible to workspace readers. A test sample is temporarily stored in PostgreSQL and cleared by the API cleanup task after expiry.
- A full rerun is an intentional new execution using the original version and stored event or an explicit input override. It can repeat downstream side effects. Deactivation blocks new ingress and leaves previous runs and histories intact.

## Deployment

Only the API needs `WORKFLOW_WEBHOOK_BASE_URL`. Configure an HTTPS origin including the reverse proxy path prefix in production. Without this setting production returns relative paths. Local mode defaults to the loopback API port. Override it when the exposed port differs. The ingress handler never derives URLs from caller-supplied host headers.

Use TLS, apply ingress rate limits and disable request body and secret header logging at the proxy. Expose only the intended routes. Local platform management is open by design. Never expose the local API publicly. This first implementation uses shared-secret header verification. Provider-specific signatures, scheduled triggers, automatic reconciliation of queued events and event retention policy are future work. See [OWASP REST security guidance](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html).
