# Switch

Use **Switch** to route one input object to named branches. Each selected output forwards the entire object unchanged.

## Try it in the builder

1. Create a workflow. Set **Manual trigger** input to `{"status":"paid","total":175}`.
2. Add **Switch** from Flow control and connect the trigger. The default field is `status`. Connect **Paid**, **Pending** and **Fallback** to separate Output nodes with corresponding names.
3. Choose **Test**. Paid receives the object. Change the trigger status to `cancelled` to exercise Fallback. Edits to **Preview input** affect only the preview, so change the trigger itself for a new test run.
4. Add another rule named **Starts with P**. Choose **Starts with** and enter `p`. Connect its port to a fourth Output. Restore `paid` and choose **All matches**. The preview highlights Paid and Starts with P. Both paths run. **First match** chooses only the earliest matching rule.
5. Save, publish, run and open **History**. Expand Switch to see the matched output names and recorded data. A matched port without a connection has no downstream work. Fallback only fires when no rule matches.

Rename or recolor an output without rewiring it. The arrows change rule priority and port order. Removing a connected rule prompts for confirmation. Undo restores the rule and its connections together.

## Comparisons

- **Field name** reads a single top-level key. Missing fields, arrays and objects match no rules.
- **Expression** supports nested paths such as `{{ $json.body.status }}` and the existing [expression language](../packages/expressions/README.md). An unresolved expression fails execution. In an active branch use `$json` to read the forwarded object. A direct `$node` reference requires exactly one emitted port.
- **Equals** and **Does not equal** compare scalar JSON values by type. Enter `true`, `null` or `42` for typed values and `"42"` for the string. Unquoted ordinary text is a string. **Contains** and **Starts with** are case-sensitive. Range operators require numbers.
- Use one to eight rules with unique names. Fallback is reserved. The comparison value of each rule is literal. To compare a computed or nested input, use the shared expression selector.

## Persistence and routing

The [definition](../packages/node-definitions/src/flow-control/switch.ts) stores string settings `valueMode` (`fixed` or `expression`), `value`, `mode` (`first` or `all`), and `rules`. The last field is a JSON-encoded array. For example, the decoded rules for a large-order branch are

```json
[
  {
    "id": "case_large",
    "label": "Large",
    "color": "#16825f",
    "operator": "gte",
    "value": "150"
  }
]
```

Use `value: "total"` in field mode with that example. An edge references `case_large` or `fallback` in `sourcePort`. IDs are unique within each node. Drafts validate the rule structure and connected IDs. Publication also validates names, operands, routing mode and expression references.

[Run detail](../apps/api/src/modules/executions/queries/run-history.query.ts) returns `matchedPorts` for a successful Switch in configured order using the run's published version. Attempt output keys retain the IDs. The [engine](../packages/engine/README.md) skips paths with no emitted input. A Merge waits for all parents to finish or skip and combines active inputs in graph order. Multiple matching branches can each perform an external action.
