# @workflow/items

Browser-safe collection operations shared by the builder and node executors. The package depends only on the shared JSON types.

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
