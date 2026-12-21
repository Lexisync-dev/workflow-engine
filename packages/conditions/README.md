# @workflow/conditions

Browser-safe scalar comparisons for Condition, Switch and Filter. The package has no runtime dependencies. `compare(actual, operator, expected)` compares values without converting numeric strings to numbers. `acceptsOperand` validates the comparison value. The caller owns routing and input error policy.

## Try Filter

Connect Manual trigger → Split Out → Filter → Output. Set the trigger input to the following JSON and leave Split Out on its default field `items`.

```json
{
  "items": [
    { "total": 150, "paid": true },
    { "total": 45, "paid": true },
    { "total": 250, "paid": false }
  ]
}
```

1. In Transformations, choose Filter. Keep the default condition `total` greater than `100`.
2. Choose Add condition. Set the field to `paid`, select Equals and enter `true`.
3. All conditions keeps item 0. Any condition keeps all three. Expand the preview samples to inspect original indexes. Test the workflow or publish and run it to see the counts in History.

The preview can derive the collection directly from Manual trigger → Split Out. Otherwise provide a [collection](../items/README.md) as sample input or use a test or History snapshot. The field picker suggests simple paths from the first ten items. Each preview group shows up to three entries, truncated at 2,048 characters. A preview runs locally without dispatching work.

## Rule syntax

- Use a field like `order.total`, `lines[0].price` or `["unit cost"]`. The left operand may also be a single reference such as `{{ $item }}` for a primitive or `{{ $index }}` for the zero-based source index.
- The comparison value is a JSON scalar or plain text. Enter `"123"` for numeric text, `123` for a number and `true` for a boolean. Use a single reference such as `{{ $item.minimum }}` to compare fields on the same item. Item references are available in Filter, [Sort](../items/README.md#try-sort), [Remove Duplicates](../items/README.md#try-remove-duplicates) and [Aggregate](../items/README.md#try-aggregate). No interpolation, JavaScript, upstream references or prototype traversal.
- Equals and Does not equal use strict scalar equality. Missing paths, arrays and objects never match, even with Does not equal. Contains and Starts with are case-sensitive. Ranges require numbers. Date before and Date after accept valid UTC calendar dates like `2026-12-21` and timestamps with seconds and a zone like `2026-12-21T12:00:00+05:00`. Invalid fixed operands block execution. Incompatible item values fail the individual comparison.
- Existing Condition keeps its numeric range type errors. Existing Switch keeps its eight operators, routing and fallback.

## Contract

Kind `filter` v1 accepts a [Split Out collection](../items/README.md) or the result of another Filter or Sort. Its settings are strings. `mode` is `all` or `any`. `rules` encodes an array of one to eight conditions. For example, the decoded rules for the demo are

```json
[
  { "id": "amount", "field": "total", "operator": "gt", "value": "100" },
  { "id": "paid", "field": "paid", "operator": "equals", "value": "true" }
]
```

Each ID is unique within the node. Fields and values are limited to 512 characters each. See [operators](src/index.ts) and [validation](../node-definitions/src/transformations/filter.ts).

The single active `out` port carries the matching collection in input order with original indexes. Zero matches emits `{"count":0,"items":[]}`. Excluded items are available through the recorded input. History derives `itemCounts.matched` and `itemCounts.excluded` from successful attempts. No new service, queue job or migration is required.
