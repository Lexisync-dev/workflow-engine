# @workflow/nodes

The [server registry](src/registry.ts) maps node kinds to executors. A handler receives the original run input, configuration, attempt number and ordered incoming values. Return JSON keyed by the output ports declared in [node definitions](../node-definitions/readme.md). An omitted port leaves its branch inactive.

Register a new executor in `handlers`. Review the other lists separately.

- `previewHandlers` allows execution in a transaction that rolls back. External effects survive database rollback.
- `retryableKinds` controls manual retry eligibility.
- `replayableKinds` allows an interrupted attempt to repeat after lease expiry. An external operation needs durable deduplication before replay can be safe.

Pass the optional `signal` to asynchronous work. Test configuration errors, output shapes and inactive branches with `bun run --cwd packages/nodes test`.
