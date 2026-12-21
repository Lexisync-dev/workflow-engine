# Join

Use **Flow control → Join** to combine related objects from two collections. Each side needs one incoming connection. The inspector shows the source labels and suggests fields separately from the first ten rows on each side. You can type a field that isn't in the sample.

## Try it

1. Give Manual trigger this sample input.

   ```json
   {
     "customers": [{ "id": 1, "name": "Ada" }, { "id": 2, "name": "Ben" }],
     "orders": [{ "customerId": 1, "total": 50 }, { "customerId": 3, "total": 25 }]
   }
   ```

2. Connect the trigger to two Split Out nodes. Set their fields to `customers` and `orders`.
3. Connect customers to **Left** and orders to **Right**, then connect Join to Output. The default keys are `id` and `customerId`.
4. Inner emits one row with `{"id":1,"name":"Ada","customerId":1,"total":50}`. Choose Full outer to also keep Ben and the order for customer 3. Left anti returns only Ben.
5. Save, publish, run and inspect History. Expect one matching pair, one unmatched left row and one unmatched right row. These counts describe the inputs before the mode filters the output.

Live preview shows up to three rows. For conditional routing or external data, select a test or historical run. The preview applies the current settings to the inputs recorded at that time. It does not issue HTTP requests.

## Behavior

| Mode    | Rows emitted                                 |
| ------- | -------------------------------------------- |
| `inner` | All matching pairs                           |
| `left`  | All pairs and unmatched left rows            |
| `right` | All pairs and unmatched right rows           |
| `full`  | All pairs and unmatched rows from both sides |
| `anti`  | Only unmatched left rows                     |

- Match one key per side. Keys accept nested fields such as `customer.id` and item references such as `{{ $item.customer.id }}` or `{{ $index }}`. Strings compare case-sensitively. A number and its string representation differ. Null and missing keys never match. Object or array keys and non-object rows fail validation during execution.
- The [hash join](../packages/items/src/join.ts) indexes the right side and visits left rows in order. Every matching right row is emitted in its original order. Unmatched right rows follow the left scan when requested. Indexes restart at zero. Two left rows and three right rows sharing a key produce six pairs.
- Default collision policy `error` rejects overlapping top-level names on matched rows, even when values agree. Use `left` or `right` to keep that side's field on conflict. Flat output leaves absent fields out. Use `nested` to produce `{left, right}` with null for a missing side.
- The output limit accepts 1–1,000 items, default 1,000. Exceeding it, 256 KiB serialized size or the workflow JSON depth limit fails the node without emitting partial output. Reduce inputs with Filter or Limit.
- An inactive side contributes an empty collection. With both sides inactive the engine skips Join. Empty collections on active branches still execute. Join is local and eligible for preview, retry and recovery replay.

## Contracts

Kind `join` has one output `out`. The configuration values are strings.

```json
{
  "mode": "inner",
  "leftKey": "id",
  "rightKey": "customerId",
  "collision": "error",
  "limit": "1000"
}
```

Specify `targetPort` on each incoming edge. Distinct inputs may share an upstream node and output.

```json
[
  {
    "source": "customers",
    "sourcePort": "out",
    "target": "join",
    "targetPort": "left"
  },
  {
    "source": "orders",
    "sourcePort": "out",
    "target": "join",
    "targetPort": "right"
  }
]
```

Drafts can omit a connection. Unknown or duplicate inputs are rejected even in drafts. Inserting Join on a wire connects Left and leaves Right for the editor. Test and publication require both ports. Existing single-input edges may omit `targetPort`, which defaults to `in`.

Run detail adds `inputs[].targetPort` for named inputs and `joinCounts` with `pairs`, `unmatchedLeft` and `unmatchedRight` for successful Join nodes. PostgreSQL already includes `target_port` in the edge key. Deploy the API, worker and web together before publishing Join graphs. See the [integration test](../tests/integration/join.test.ts).
