# Webhook Trigger

A Webhook Trigger starts a workflow when another system sends an authenticated GET or POST request. By default the caller gets an acknowledgement immediately after dispatch. Add [Respond to Webhook](#respond-to-webhook) for a custom JSON reply. Open **History** to see what the worker did.

[Run the local demo](#run-the-local-demo) · [Set up a workflow](#set-up-a-workflow) · [Send a request](#send-a-request) · [Map the payload](#map-the-payload) · [Troubleshoot](#troubleshoot) · [API reference](../packages/triggers/README.md)

|                 | Test URL                                 | Production URL                                       |
| --------------- | ---------------------------------------- | ---------------------------------------------------- |
| Use it to       | Inspect a sample and build expressions   | Start a real execution, including external actions   |
| Reads from      | Latest saved workflow revision           | Explicitly activated published version               |
| Available for   | One accepted request within five minutes | Repeated requests while active                       |
| Sender supplies | Webhook secret, optional event ID        | Webhook secret and a stable ID for each event        |
| Where to look   | **Webhook settings** → **Test event**    | **History** → select a run → expand a node           |
| HTTP 202 means  | The API captured the sample              | The API accepted the event or recognized a duplicate |

**Production URL** is the builder's name for the live endpoint, even on a local Podman stack. A local live delivery can still call an external service if the workflow is configured to do so.

## Run the local demo

Use this shortcut only if the local orders demo and its private sender already exist. Both are local setup. A new checkout can follow [Set up a workflow](#set-up-a-workflow) without either one.

Open the [builder](http://127.0.0.1:3000/builder), use the folder menu and choose **Webhook demo · Create an order**. The graph is **Incoming order → Create order → Order receipt**. Run these commands from the repository root.

```sh
# Capture a sample without calling the orders service.
bun .env.webhook-demo/send.mjs test 3 25

# Send a live order with quantity 3 and unit price 25.
bun .env.webhook-demo/send.mjs live 3 25
```

The test command starts a listener if necessary and replaces a previously captured sample. Open **Webhook settings** and refresh to see it. The live command prints the run ID and polls the result. The local orders service returns HTTP **201** and a total of **75**. The webhook itself returns **202**. Those status codes describe two different HTTP requests.

To check duplicate handling, send the same order twice with the same event ID.

```sh
order_id="demo-$(date +%s)"
bun .env.webhook-demo/send.mjs live 4 25 "$order_id"
bun .env.webhook-demo/send.mjs live 4 25 "$order_id"
```

Both commands should print the same run ID. History should show one new run with a total of 100. Omitting the last argument generates a fresh ID on each invocation. The sender is tied to the local POST demo and reads its secret from a private Git-ignored file. Keep that file private.

## Set up a workflow

1. Start the [local stack](../README.md#run-with-rootless-podman-on-linux) with [credential storage enabled](../packages/credentials/README.md#enable-storage). For a first test you only need **Webhook Trigger → Output**. This graph requires no outbound endpoint or API key.
2. In [Credentials](http://127.0.0.1:3000/credentials), choose **Add credential** and select **Webhook secret**. Use a dedicated random value of 32–4096 printable ASCII characters without spaces. Save the same value in the sender's secret store. The API only returns metadata after creation.
3. Start a [new workflow](http://127.0.0.1:3000/builder?workflow=new). Select the manual trigger and change **Trigger type** to **Webhook Trigger**. Switching preserves the node ID and connections and replaces the trigger settings. A workflow has exactly one trigger.
4. Choose **POST**, select the webhook credential, connect **Output**, name the workflow and **Save**. On a webhook graph, **Webhook settings** opens the trigger inspector. Use the listener in that inspector for testing.
5. Choose **Listen for test event**, copy the **Test URL** and [send a request](#send-a-request). Look for **Event captured**. Choose **Use for previews** to make the JSON available to downstream expression previews. This copies the sample into editor memory. **Clear sample** removes the server capture. To capture another sample, clear the first and start a new listener.
6. Choose **Publish**, then **Activate v1** in the inspector. Copy the **Production URL** and send a live event. Open **History** and select the run matching the returned `runId`. Expand the trigger to inspect the received event, then inspect the next node's input and output.

**Publishing and activation are separate.** If v1 is active, saving and publishing v2 leaves v1 in service. Choose **Activate v2** to switch the stable live URL to v2. The sender must then use v2's method and credential. **Deactivate** stops new live deliveries. Already accepted runs continue, and test listeners have their own **Stop listening** control.

## Send a request

Use the URL copied from the inspector. Enter the secret in the sending system's environment as `WEBHOOK_SECRET`. A platform bearer token and the credential UUID cannot authenticate an incoming webhook. Keep secrets out of URLs, payloads and shell history.

In Bash or Zsh, run this line on its own. Paste the secret and press Enter. The terminal hides your input.

```sh
read -rs WEBHOOK_SECRET
```

Set the remaining variables in the same shell. Replace the URL placeholder before running the sender.

```sh
export WEBHOOK_SECRET
export WEBHOOK_URL='<paste the full Test URL or Production URL>'
export EVENT_ID="order-$(date +%s)"
export WEBHOOK_METHOD=POST
```

Run the following sender with Bun. For a GET trigger, set `WEBHOOK_METHOD=GET` in the environment and use its matching URL. This example adds a query field and a request ID so you can see both in the inspector.

```sh
bun -e '
const {WEBHOOK_URL, WEBHOOK_SECRET, EVENT_ID, WEBHOOK_METHOD: method} = process.env;
if (!WEBHOOK_URL || !WEBHOOK_SECRET || !EVENT_ID || !["GET", "POST"].includes(method))
  throw Error("Check the four sender variables");
const url = new URL(WEBHOOK_URL);
url.searchParams.set("source", "shop");
const headers = {
  "X-Webhook-Secret": WEBHOOK_SECRET,
  "X-Event-Id": EVENT_ID,
  "X-Request-Id": "request-42"
};
if (method === "POST") headers["Content-Type"] = "application/json";
const response = await fetch(url, {
  method, headers, redirect: "error",
  body: method === "POST" ? JSON.stringify({quantity: 3, unitPrice: 25}) : undefined
});
console.log(response.status, await response.text());
'
```

For the first live call, change `WEBHOOK_URL` to the Production URL. For each new business event, assign a **new** `EVENT_ID`. Keep the same ID and payload when retrying an uncertain delivery. Run `unset WEBHOOK_SECRET` when finished.

| Result                   | Example response body                          |
| ------------------------ | ---------------------------------------------- |
| Test capture             | `{"captured":true}`                            |
| First live delivery      | `{"runId":"<run-uuid>","duplicate":false}`     |
| Matching live redelivery | `{"runId":"<same-run-uuid>","duplicate":true}` |

The default acknowledgement contains no workflow output. An authorized client can use the [run detail API](../apps/api/README.md#workflow-operations).

## Respond to Webhook

1. Connect **Webhook Trigger → Respond to Webhook**. Find the response node under Outputs. A workflow can contain one response node. It ends its branch.
2. Choose status `201`. For a fixed JSON body enter `{"accepted":true}`. For a dynamic body select Expression and enter `{{ $json.body }}` to return the incoming POST body. Only map data intended for the caller.
3. Set headers to `{"X-Workflow-Result":"created"}`. Save, publish and activate this version.
4. Use the Production URL with a fresh event ID and the configured webhook secret. The test listener only captures a sample. Inspect the live result in History under Respond to Webhook.

The node kind is `respondToWebhook`. Its configuration contains four strings. For example, the fixed example above serializes as follows.

```json
{
  "status": "201",
  "valueMode": "fixed",
  "value": "{\"accepted\":true}",
  "headers": "{\"X-Workflow-Result\":\"created\"}"
}
```

The status may be 2xx, 4xx or 5xx except 204 and 205. The response is JSON up to 64 KiB. Provide up to eight unique static `X-Workflow-*` headers with printable ASCII values of 1–256 characters. Content type, caching and other headers stay under API control. A custom 4xx or 5xx response does not itself fail the run.

The live caller receives the committed response as soon as that node succeeds. Other branches can still be executing. A matching redelivery on the same active version can read the stored response without repeating the run. A different active version cannot replay an old response. A manual rerun recomputes output only.

| Situation before a response is available                                                                            | HTTP result                                                |
| ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Suspended run, skipped response branch at completion, 10-second reply deadline or 32 active replies per API process | Default 202 acknowledgement with run ID and duplicate flag |
| Run fails or is cancelled                                                                                           | Generic 502 without workflow failure details               |
| Dispatch unconfirmed                                                                                                | 503. Retry the original event ID and payload               |

The reply deadline starts after admission and dispatch. Disconnecting stops the wait. A timeout or disconnect leaves the workflow running. No delayed callback is sent.

## Map the payload

The trigger emits one object on its `out` port. For the POST example above, with `EVENT_ID=order-42`, the next node receives this JSON.

```json
{
  "method": "POST",
  "eventId": "order-42",
  "query": { "source": "shop" },
  "headers": {
    "x-request-id": "request-42",
    "content-type": "application/json"
  },
  "body": { "quantity": 3, "unitPrice": 25 }
}
```

With GET, `body` is `{}` and query values are strings. Only the selected headers above are copied. Keep sensitive information out of event data because workspace readers can inspect samples and live run history.

| Goal in the next node            | Expression                            | Example value                   |
| -------------------------------- | ------------------------------------- | ------------------------------- |
| Forward the original JSON object | `{{ $json.body }}`                    | `{"quantity":3,"unitPrice":25}` |
| Read quantity                    | `{{ $json.body.quantity }}`           | `3`                             |
| Read the source query field      | `{{ $json.query.source }}`            | `"shop"`                        |
| Refer to the business event      | `{{ $json.eventId }}`                 | `"order-42"`                    |
| Read the optional request ID     | `{{ $json.headers["x-request-id"] }}` | `"request-42"`                  |

To extend the example, insert **HTTP Request** between the trigger and Output. [Approve the destination](../packages/nodes/readme.md#configure-an-endpoint) on both the API and worker. Select POST, its approved endpoint and the outbound credential. Set **Value mode** to **Expression** and use `{{ $json.body }}` alone as the JSON body. This preserves the object's type. Approve `response: "json"` for the destination if the receipt needs the response body.

The **Webhook secret** verifies the sender at the API. The **API key** or **Bearer token** authenticates the worker to the downstream service. The two credentials serve different callers. No authentication header is forwarded from the incoming request.

## Troubleshoot

| What you see                     | What to check                                                                                                                                                                            |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No secret in the picker          | Enable the vault, create an active credential of type **Webhook secret**, then return to the inspector.                                                                                  |
| 400 or 415                       | Send a JSON object with `Content-Type: application/json` for POST. For GET, omit the body. Check the [event ID and query rules](../packages/triggers/README.md#request-limits).          |
| 401                              | Verify `X-Webhook-Secret` against the credential selected on the relevant version. Replacement and revocation invalidate the previous secret immediately.                                |
| 404                              | Check the URL and configured method. A test URL expires after five minutes, one capture, a revision change or a new listener. For live requests, confirm the active version.             |
| 409                              | On delivery, an event ID was reused with different input. On a management action, refresh the saved workflow and activation state. Publish before activating.                            |
| 413                              | Reduce the event size. The normalized event including metadata must fit in 64 KiB.                                                                                                       |
| 503 or network timeout           | Check the queue and retry with the **same event ID and input**. A committed run may already exist.                                                                                       |
| 202 but no new run               | Check for `captured:true` or `duplicate:true`. For a new live event, refresh History and check worker and Redis health if it stays queued.                                               |
| Live run failed after acceptance | Inspect the first failed node. For HTTP Request, check the approved method, URL, outbound credential and expected response mode. Verify remote effects before rerunning.                 |
| Sender cannot reach the URL      | Loopback addresses refer to the sender's own host or container. Check the [public API base and reverse proxy](../packages/triggers/README.md#deployment). Keep local management private. |

**Redelivery and rerun have different effects.** Redelivery uses the original event ID to find the existing run. **History → Rerun** starts a new run of the original published version and can repeat downstream requests. If you edit the input, provide the entire event object, including the `body` field used by downstream expressions.
