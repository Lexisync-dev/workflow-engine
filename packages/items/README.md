# @workflow/items

Browser-safe collection operations shared by the builder and node executors. The package uses shared JSON types and the date parser from `@workflow/conditions`. Import the public entry point. [Collection validation](src/collection.ts), [Split Out](src/split-out.ts), [Filter](src/filter.ts), [Sort](src/sort.ts), [Limit](src/limit.ts), [Remove Duplicates](src/remove-duplicates.ts), [Aggregate](src/aggregate.ts), [Loop Over Items](src/loop.ts), [Append Collections](src/append.ts) and [Join](src/join.ts) share [item types](src/types.ts).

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

The preview shows up to six rows with source indexes and field values. For sample data the inspector follows a linear chain from Manual trigger through Split Out and any Filter, Sort, Limit, Remove Duplicates or Aggregate steps. Otherwise supply a collection or use a Test or History snapshot. Recorded inputs reflect the selected execution.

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

## Try Limit

Connect Manual trigger → Split Out → Sort → Limit → Output. Use `{"items":[{"total":150},{"total":40},{"total":250}]}` as input. Leave Sort on its default descending numeric `total` field.

1. Open Limit under Transformations. The default keeps the first item, total 250, source index 2.
2. Set Maximum items to 2. First items returns totals 250 and 150. Last items returns 150 and 40 in that order.
3. Set Maximum items to 0 to preview an active empty collection. The inspector shows kept and excluded counts and up to three retained items. Save, publish and run to inspect the result in History.

Kind `limit` v1 uses string settings `{"position":"first","count":"1"}`. Position accepts `first` or `last`. Count accepts whole decimal numbers from 0 to 1,000. Larger counts than the available items keep the entire input. The single `out` port preserves the current order, original indexes and JSON values and updates the count. Limit applies after its input has been collected. It does not reduce an earlier HTTP response or bypass Split Out size limits.

## Try Remove Duplicates

Connect Manual trigger → Split Out → Remove Duplicates → Output. Keep Split Out on the default field `items`. Use this input.

```json
{
  "items": [
    { "customer": { "id": 7 }, "total": 20 },
    { "customer": { "id": 4 }, "total": 30 },
    { "customer": { "id": 7 }, "total": 80 },
    { "total": 10 }
  ]
}
```

1. Entire item keeps all four items because their JSON values differ.
2. Choose Selected fields and add `customer.id` from the input. First occurrence keeps source indexes 0, 1 and 3. The preview flags index 3 because it lacks that field.
3. Choose Last occurrence to keep indexes 1, 2 and 3. Add `total` as a second comparison field to keep all four again. Test, publish and run to see retained and excluded counts in History.

Kind `removeDuplicates` v1 takes string settings. Defaults are `{"compare":"whole","fields":"","keep":"first"}`. Set `compare` to `fields` for one to eight distinct field paths, one per line. Nested paths, array indexes and item references such as `{{ $item.customer.id }}` follow [Filter syntax](../conditions/README.md#rule-syntax). Set `keep` to `last` to retain the final occurrence of each group.

Comparison is scoped to a single input collection. Whole-item matching considers each item's JSON value and ignores its source index. Object property order is irrelevant, array order matters and strings are case-sensitive. Numbers and numeric strings are distinct. All selected values must match. An absent field or incompatible path keeps the item individually. Explicit nulls match other nulls.

The single active `out` port preserves the surviving records' current order and source indexes. Put Sort before Remove Duplicates to control priority. Empty input produces an empty collection. Nothing is remembered between runs.

## Try Aggregate

Connect Manual trigger → Split Out → Aggregate → Sort → Output. Leave the Split Out field set to `items` and use the following trigger input.

```json
{
  "items": [
    { "region": "east", "total": 20 },
    { "region": "west", "total": 60 },
    { "region": "east", "total": 30 }
  ]
}
```

1. In Aggregate, leave Count items as the first metric. Add Sum, enter `total` as the numeric field and name the output `revenue`. The preview shows one summary with count 3 and revenue 110.
2. Set Group by to `region`. The east summary has count 2 and revenue 50. The west summary has count 1 and revenue 60.
3. In Sort, select `revenue` as a Number in descending order. West now comes first. Inspect Aggregate in History for the input count and the number of summaries before sorting.

### Aggregate contract

Kind `aggregate` v1 stores two strings. `groupBy` is an optional item field path, blank for a single summary. `metrics` is a JSON-encoded list of one to eight entries with distinct IDs. For the example, the decoded list is

```json
[
  { "id": "first", "operation": "count", "field": "", "name": "count" },
  { "id": "second", "operation": "sum", "field": "total", "name": "revenue" }
]
```

- Use a nested field such as `order.total`, a primitive value reference `{{ $item }}` or the source index `{{ $index }}`. Names must be unique identifiers of up to 64 characters. The keys `group`, `__proto__`, `constructor` and `prototype` are reserved.
- Group keys are scalar JSON values. Null forms its own group. Missing fields, objects and arrays fail grouping. Groups follow first appearance and retain key types. Each summary has a new zero-based index and includes the grouping value under `group` when grouping is enabled.
- `count` counts every input row. Numeric metrics skip missing and null values and reject other non-numbers. With no numeric values, `sum` returns 0 and `average`, `min` and `max` return null. Calculations use JavaScript numbers and reject overflow.
- Empty input produces one summary without grouping and zero summaries with grouping. The active `out` collection's count is the number of summaries. Each summary contains its named metrics. Existing collection size limits apply.

## Try Append Collections

1. Set a Manual trigger to `{"new":[{"id":1},{"id":2}],"backlog":[{"id":2},{"id":3}]}`.
2. Connect it to two Split Out nodes. Set their fields to `new` and `backlog`.
3. Connect both to **Flow control → Append Collections**, then connect Output. The inspector lists the source labels and IDs in processing order. Select the direction that places the new orders first.
4. Check that the preview reports four items. Test or publish and run. Expect IDs 1, 2, 2, 3 with indexes 0 through 3. Add Remove Duplicates after Append if each ID should appear once.

### Append contract

- The node kind is `append`. The only setting is `order`, either `asc` (default) or `desc`. Source IDs use case-sensitive string comparison. Renaming a label, moving nodes and saving the graph leave IDs unchanged.
- The scheduler waits for all connected branches to resolve. Only active inputs contribute. Empty collections count as active. With no active inputs the scheduler skips the node. Each active input must be a valid collection.
- Rows keep their order within each branch. The single `out` collection keeps duplicates and assigns new consecutive indexes. The combined result must fit 1,000 items and 256 KiB. Invalid inputs or oversized output fail the entire node.
- Sample preview computes supported local collection branches. For routing or external data select a test or run to see its original output. Run detail includes `appendCounts.collections` and `appendCounts.items` for successful attempts.

## Try Join

Follow the [customers and orders walkthrough](../../docs/JOIN.md#try-it). The browser-safe `planJoin(left, right, options)` returns match counts and an `output()` function. History can report pairs and unmatched rows without rebuilding the output collection. Callers must use validated collections. The node definition compiles the field selectors and resolves the two named input values.

## Group By and Flatten

[Group By](src/group-by.ts) forms first-seen groups with their original JSON rows. [Flatten](src/flatten.ts) can expand these arrays or lift nested object fields. See the [four-node walkthrough](../../docs/TRANSFORMATIONS.md).
