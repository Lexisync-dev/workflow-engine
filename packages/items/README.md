# @workflow/items

Browser-safe collection operations shared by the builder and node executors. The package uses shared JSON types and the date parser from `@workflow/conditions`. Import the public entry point. [Collection validation](src/collection.ts), [Split Out](src/split-out.ts), [Filter](src/filter.ts) and [Sort](src/sort.ts) share [item types](src/types.ts).

## Try Split Out

1. Connect Manual trigger → Split Out → Output. Set the trigger input to `{"orders":[{"id":9},{"id":3}]}`.
2. Under Transformations → Split Out, choose Field name and enter `orders`. The default field is `items`. Field names are literal, including dots. For nested data, select Expression and use a single reference such as `{{ $json.body.orders }}`.
3. Check the collection preview. It shows up to three items, capped at 2,048 characters. Use the sample input, a test result or a recorded run. A sample represents the input to this node.
4. Choose Test, or save, publish and run to inspect the persisted output in History.

The `out` port emits this object for the example above.

```json
{
  "count": 2,
  "items": [
    { "index": 0, "json": { "id": 9 } },
    { "index": 1, "json": { "id": 3 } }
  ]
}
```

Use `{{ $json.items[0].json.id }}` downstream to read the first ID. Check `count` before indexing a possibly empty collection. Other fields from the parent are available through upstream node references.

## Contract

- `splitOut(value)` takes a JSON array and returns an ItemCollection. Each WorkflowItem retains its zero-based source index, duplicates and original JSON type. Nested arrays remain intact. Treat the JSON values as immutable.
- An empty array emits `{"count":0,"items":[]}` on the active port. A missing field or non-array fails the node. A skipped branch emits no port.
- The collection is limited to 1,000 items and 256 KiB of serialized UTF-8 including wrappers. The executor and inspector also enforce the workflow JSON depth limit of 12. Oversized results fail as a whole.
- Each downstream node executes once for the whole collection. No implicit iteration, per-item retries or extra HTTP calls. A retry or replay of Split Out recomputes the collection from its input.
- The registry kind is `splitOut`, version 1, with string settings `valueMode` (`fixed` or `expression`) and `value`. No migration or additional service is needed.

## Try Sort

Connect Manual trigger → Split Out → Sort → Output. Use the default Split Out field `items` with this trigger input.

```json
{
  "items": [
    { "total": 120, "customer": { "name": "Zoe" } },
    { "total": 200, "customer": { "name": "Sam" } },
    { "total": 120, "customer": { "name": "Ada" } }
  ]
}
```

1. Under Transformations choose Sort. The default is `total`, Number, Descending, Nulls last. The preview shows source indexes 1, 0, 2.
2. Add a sort field. Set `customer.name` to Text, Ascending. The tie now resolves to Ada before Zoe, yielding 1, 2, 0.
3. Move the text field up to make it primary. The result becomes 2, 1, 0. Undo restores the previous priority. Use Test or publish and run to inspect the complete output.

The preview shows up to six rows with source indexes and field values. For sample data the inspector follows a linear chain from Manual trigger through Split Out and any Filter or Sort steps. Otherwise supply a collection or use a Test or History snapshot. Recorded inputs reflect the selected execution.

### Sort contract

Kind `sort` v1 has one string setting, `rules`, encoding an ordered array of one to eight fields with unique IDs. The decoded settings for step 2 are

```json
[
  {
    "id": "total",
    "field": "total",
    "type": "number",
    "direction": "desc",
    "nulls": "last"
  },
  {
    "id": "name",
    "field": "customer.name",
    "type": "string",
    "direction": "asc",
    "nulls": "last"
  }
]
```

- Field paths support nested keys and array indexes. Use `{{ $item }}` for a primitive, `{{ $item.lines[0].amount }}` for a nested field or `{{ $index }}` with Number to order by original index.
- Text uses case-sensitive UTF-16 ordering, independent of locale. Numbers must be finite. Boolean ascending puts false first. Dates use [Filter's UTC and explicit zone rules](../conditions/README.md#rule-syntax). A non-null value of the wrong type fails the node. No automatic conversions are applied.
- Null and missing values share a group. Each field places that group first or last independently of direction. The next field breaks ties. Complete ties keep their incoming order.
- The output port `out` carries a new collection with unchanged count, original indexes and JSON values. An empty collection remains active. Source indexes must be unique integers from 0 to 999 and may appear in any order. The current array position is separate from the source index. Filter preserves this order.
