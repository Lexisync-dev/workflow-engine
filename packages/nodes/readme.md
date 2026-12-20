# @workflow/nodes

The [server registry](src/registry.ts) maps node kinds to executors. A handler receives the original run input, configuration, attempt number and ordered incoming values. Return JSON keyed by the output ports declared in [node definitions](../node-definitions/readme.md). An omitted port leaves its branch inactive.

Register a new executor in `handlers`. Review the other lists separately.

- `previewHandlers` allows execution in a transaction that rolls back. External effects survive database rollback.
- `retryableKinds` controls manual retry eligibility.
- `replayableKinds` allows an interrupted attempt to repeat after lease expiry. An external operation needs durable deduplication before replay can be safe.

Pass the optional `signal` to asynchronous work. Test configuration errors, output shapes and inactive branches with `bun run --cwd packages/nodes test`.

## HTTP Request

The HTTP Request node sends one request when a published execution reaches it. The API and worker require the same `WORKFLOW_HTTP_TARGETS` JSON array. By default no destinations are enabled. In local development anyone with API access can invoke approved requests. Only use trusted test endpoints and synthetic credentials.

### Configure an endpoint

1. For authenticated requests, enable [credential storage](../credentials/README.md), create a credential under **Credentials** and copy its UUID. Keep the value out of URLs, request bodies and logs.
2. Define up to 100 targets in the ignored root .env for Compose or supply them through deployment configuration. Replace the example URLs and UUID with your own. Each URL is an exact, canonical HTTPS origin and path, including the trailing slash for a root URL. Exclude URL credentials, query strings and fragments. The API exposes this metadata to readers. Only explicit local mode also accepts HTTP on 127.0.0.1 for test fixtures. Loopback inside a container refers to that container.
3. Recreate API and worker with the new configuration. Reload the builder, add **Integrations → HTTP Request**, choose the method, endpoint and matching credential. Save, publish and run. **Test** is unavailable for graphs containing external actions.

```dotenv
WORKFLOW_HTTP_TARGETS='[{"method":"GET","url":"https://api.example.test/catalog","response":"json"},{"method":"POST","url":"https://api.example.test/orders","kind":"bearer","credentialId":"<credential-uuid>"}]'
```

Omit both `kind` and `credentialId` for unauthenticated access. Each entry authorizes one exact combination of method, URL and credential. Use `bearer` for Authorization with a Bearer prefix or `apiKey` for X-API-Key. Publication checks the workspace, kind and current status. Dispatch checks the worker's configuration again and uses the [lease-bound resolver](../credentials/src/resolver.ts) to obtain the current value. Removing approval or revoking a credential blocks subsequent lookups.

### Input and output

GET and DELETE send no body. POST, PUT and PATCH send JSON with a 64 KiB limit. Enter fixed JSON such as `{"order":19}` or select Expression and use a standalone reference such as `{{ $json.payload }}` to preserve an object. Templates combining literals with references produce a JSON string. Workflow inputs and configured bodies are visible in workflow data. Never put secrets there.

Success requires a 2xx response. The default output is `{"status":200}` on port `out`. Set `response` to `json` only for trusted endpoints returning non-sensitive data. This adds a `body` field with parsed JSON (null on 204). For example, a downstream expression can read `{{ $json.body.total }}`. A 64 KiB decoded body limit and shared JSON checks apply. Response headers are discarded. Known sensitive field names and direct credential reflections cause failure. These checks cannot identify all sensitive content or transformed secrets. JSON results persist in execution history.

The executor refuses redirects and uses the shorter of ten seconds and the remaining run budget. Cancellation cannot undo a request already sent. Never assume exactly-once delivery. Failed HTTP attempts cannot be retried from history or automatically replayed after lease loss. A full rerun can repeat external effects. Verify provider state before rerunning. Use a stable provider-supported deduplication key in the body when available.

Operators control the destination list and DNS trust boundary. Restrict outbound network access at deployment as well. See [OWASP SSRF prevention guidance](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).
