# Loop Over Items

Use **Flow control → Loop Over Items** to apply ordered transformations to each item in a collection. The node processes batches sequentially and sends one combined collection through `out` when all batches succeed. A downstream HTTP Request runs once. Canvas cycles and per-item calls to other nodes are unsupported.

## Try it

1. Connect Manual trigger → Split Out → Loop Over Items → Output.
2. Set the manual input to `{"items":[{"total":10},{"total":15},{"total":20}]}`. Split Out reads `items`.
3. Set batch size to 2. Change the first operation from Replace item to Multiply, target `total`, value `2`.
4. Add a Set field step with target `part` and value `{{ $batch }}`. Expect totals 20, 30 and 40 with parts 1, 1 and 2. The preview shows up to three results.
5. Save, publish and run. History shows two completed batches and three processed items. Check Output for a single collection with source indexes 0, 1 and 2.

## Configuration

The persisted kind is `loopOverItems`. The default batch size is 10. The default step returns the original item. Both configuration values are strings.

```json
{
  "batchSize": "2",
  "steps": "[{\"id\":\"double\",\"operation\":\"multiply\",\"field\":\"total\",\"value\":\"2\"},{\"id\":\"part\",\"operation\":\"set\",\"field\":\"part\",\"value\":\"{{ $batch }}\"}]"
}
```

- Choose a batch size from 1 to 1,000. The collection limit is 1,000 items and 256 KiB including the envelope. Empty input returns an empty collection without checkpoints.
- Use 1–8 steps with distinct IDs. Each step sees the result of the preceding step. Target fields are literal top-level object keys. Use `set` to write a field or `add`, `subtract`, `multiply` for numeric fields and numeric operands. Use `replace` to return a new item value, including a scalar.
- Values accept JSON literals, plain text or one reference. Use `{{ $item }}`, `{{ $item.customer.id }}`, the original zero-based `{{ $index }}` or the one-based `{{ $batch }}`. Sorting and filtering preserve source indexes. Batch numbers follow the current order.
- Missing references, invalid arithmetic and limit violations fail the node. No partial collection reaches downstream nodes.

## Recovery and history

Preview runs without checkpoints. In leased execution, the [journal](../packages/orchestrator/src/loop-journal.ts) locks the run and checks the lease, active attempt and cancellation before saving each complete batch. A replacement worker for the same run reads the saved prefix and recomputes any unfinished batch. Cancellation stops further commits. Inline steps have no external side effects.

A retry starting at this failed node or a full rerun creates a new run and starts at batch one. Retrying a later failed node can reuse a completed loop output. There is no individual item retry or skip-on-error mode.

Run detail at `GET /playground/workflows/:id/runs/:runId` includes optional `nodes[].loopProgress`. Fields `completed` and `total` count batches. Fields `processed` and `items` count rows. The example finishes with `{"completed":2,"total":2,"processed":3,"items":3}`. History reports committed progress even if the run subsequently stops. See [database setup](database/README.md#loop-checkpoints) and the [recovery test](../tests/integration/loop.test.ts).
