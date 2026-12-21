# Transformation nodes

All four nodes appear under **Transformations**. They are local, support Test, retry and worker recovery, and emit one `out` value. They need no migration. Use sample JSON for local chains or choose a test or History snapshot to apply the current settings to that node's recorded input.

## Try all four

Connect Manual trigger → Split Out → Text → Date & Time → Group By → Flatten → Output. Use this manual input.

```json
{
  "items": [
    { "customer": " Ada ", "date": "2024-01-01T01:30:00+02:00" },
    { "customer": "Ben", "date": "2024-02-29" },
    { "customer": "Ada", "date": "2024-03-01" }
  ]
}
```

1. Split Out reads `items`.
2. In Text choose Trim whitespace and set both Text field and Output field to `customer`.
3. In Date & Time choose Calendar date, leave Date field as `date` and set Output field to `day`. The first row becomes `2023-12-31` in UTC.
4. Group By defaults to `customer`. Expect two groups with two rows for Ada and one for Ben. Try adding `day` as a second key to get three groups, then remove it.
5. Flatten defaults to the `items` array of each group. The final three rows are Ada, Ada, Ben in group order. Save, publish and run. History shows two groups and three flattened rows.

## Contracts

Configuration values are strings. The [catalog](../packages/node-definitions/src/core/registry.ts) exposes defaults and operation choices. Field selectors accept paths like `customer.id` or references like `{{ $item.customer.id }}`. Output names are top-level identifiers up to 64 characters. Collection results retain the 1,000 row, 256 KiB UTF-8 and workflow JSON depth limits. Invalid input or overflow fails the node without emitting partial results.

### Group By · groupBy

`keys` is a JSON string encoding 1–8 entries, each with a stable ID, source field and distinct output name. For example, use `[{"id":"first","field":"customer.id","name":"buyer"}]`. The `itemsField` name defaults to `items` and must differ from key names. Each output row contains the selected key values and an array of the original JSON records.

Matching uses typed scalar tuples. Groups follow first appearance and records retain input order within each group. Missing fields can fail (`error`), discard that row (`skip`) or group alongside explicit nulls (`null`). The `maxSize` limit is 1–1,000 per group. Empty input emits no groups.

### Flatten · flatten

- `mode=array` expands `field` into new rows with consecutive indexes. Choose `{{ $item }}` for rows that are arrays themselves. Empty arrays contribute zero rows. The parent fields are discarded.
- `mode=object` expands nested object keys using `separator` (default dot) while preserving source indexes, arrays and empty objects. A collision fails the operation. Read a literal dotted key using bracket notation such as `{{ $item["customer.id"] }}`.
- `depth` is 1–12. One level expands the selected array or lifts immediate child fields.

### Date & Time · dateTime

Choose `scope=collection` (default) or `object`. Read `field` and write `output`, overwriting any previous value. Accept calendar dates, ISO timestamps with seconds and an explicit zone, or integer Unix milliseconds. All output uses UTC. Operations are `iso`, `date`, `time`, `epoch`, `start` (UTC midnight) and `shift`. Shift by a signed integer `amount` of minutes, hours, days or weeks. One day is 24 hours. Invalid dates and timezone-free timestamps fail.

### Text · text

The same scope, source and output settings apply. Text accepts strings. Operations are `trim`, `upper`, `lower`, `length`, `slice`, `replace` and `split`. Length and slicing count Unicode code points. Slice starts at zero with an exclusive end, allows negative offsets and defaults to the end when blank. Replace uses literal `find` and `replacement` strings. Split uses `find` as the delimiter and returns up to 1,000 parts. Follow with Flatten to expand those arrays.

Field transformations preserve collection indexes. Group By and array Flatten assign new indexes. Run detail uses `summaryCounts.input` and `summaryCounts.output` for successful collection transformations. Single-object transformations do not report row counts.
