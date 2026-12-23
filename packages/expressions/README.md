# @workflow/expressions

A browser-compatible expression parser, validator and evaluator for workflow values. Its only workspace dependency is the shared JSON types.

## Example graph for the preview API

1. Create a Manual Trigger with `{"total":8,"factor":3}`.
2. Connect a Math node. Set Field to `total`, Operation to Multiply, Value mode to Expression and Value to `{{ $json.factor }}`.
3. Connect a Set Field node. Name the field `receipt`, choose Expression and enter `Total {{ $json.total }} for run {{ $execution.id }}`.
4. Run the preview. The receipt includes a total of 24 and the preview run ID. Publish and execute to see the worker run ID instead.

Node references store the node ID. For a trigger with ID `order`, use `{{ $node['order'].json.total }}` to get the original 8 downstream of Math.

## Builder inspector

Choose Expression on Set field, Math or Condition. Use Insert reference to insert at the cursor or replace a selection. For current input and upstream references, type a field path before the closing braces. Connected upstream nodes can still be skipped at runtime.

Quoted keys may contain delimiters. For example, `{{ $json["a}}b"] }}` reads the key `a}}b`. Single and double quotes are supported. Backslash escapes are outside the grammar.

## Map fields from previous outputs

Run **Test**, or choose **Use for previews** on a finished run in **History**. Select a downstream Set field, Math or Condition node and choose Expression mode. Open **Map fields**, select an upstream node and filter its fields. Use the arrow next to an object or array to explore children. Filtering applies to the current level.

Drag a field onto **Value**, click it, or focus it and press Enter. A selection or caret inside a reference replaces that reference. A caret in literal text inserts at that position. With no selection history, a single reference is replaced and a mixed template is extended. Select the entire value to replace a template. Use the builder’s Undo button to revert a mapping.

For example, in the order starter, run Test and select Subtotal. Choose New order in Map fields and drag quantity onto Value. The expression becomes `{{ $node['order'].json.quantity }}`. It resolves against each execution’s output. Only the reference is saved. The preview snapshot remains in memory.

## Field autocomplete

Choose **Expression** in the inspector. Type `{{ $json.` or use **Insert reference** to see available fields. Type more characters to filter the first 40 matches. Use the arrow keys to navigate, Enter or Tab to accept, Escape to close and Ctrl+Space to reopen. Click a field to insert it directly.

Type a dot after an object or `[` after an array to explore nested data. For example, entering `{{ $json.items[0].` can suggest `["unit price"]`. Accepting a field at the end of an unfinished expression adds closing braces.

Suggestions use the live preview source. Use **Test** or **History → Use for previews**, then insert an upstream reference such as `{{ $node['order'].json }}`. Only connected ancestors with captured, single-port outputs supply fields. Sample overrides apply to `$json` alone. Keys outside the supported path grammar are omitted.

## Live preview

The inspector evaluates the expression as you type and shows the JSON type and value before the node applies its operation. It uses the same path evaluator as the worker. Editing preview data never executes a node.

- **Sample input** starts with the manual trigger JSON. Edit the object to model the current node’s input. The sample execution ID is `sample`.
- **Last test** uses the input routed through the ports in the tested graph. Run Test again to refresh the snapshot.
- **History** lets you choose **Use for previews** on a finished run. The inspector shows its short ID and version. It reads recorded inputs and successful outputs, including reused attempts.
- **Use sample for $json** replaces only the current input. References to upstream nodes and the execution ID still use the snapshot. A skipped node has no output. A disconnected node cannot be referenced.

The sample is shared across this workflow’s inspector fields until reset or reload. **Clear preview data** removes both snapshots and resets the sample. Preview data is excluded from workflow saves, browser drafts and undo history. Values longer than 4,096 characters are abbreviated in the result.

## Supported expressions

| Value                                     | Result                                                  |
| ----------------------------------------- | ------------------------------------------------------- |
| `{{ $json }}`                             | The current incoming JSON object                        |
| `{{ $json.items[0]["unit price"] }}`      | A field on the first array item                         |
| `{{ $node['order'].json.customer.name }}` | A field from a completed ancestor with one emitted port |
| `{{ $execution.id }}`                     | The current run ID                                      |
| `Order {{ $json.id }}`                    | Text with a scalar value inserted                       |

Use a single reference with no surrounding text to preserve the original JSON type. Math requires a finite number. Condition requires a number for range tests and a scalar for equality. Set Field accepts JSON. Text interpolation does not recursively evaluate data.

Fixed mode is the default, including on older workflows with no `valueMode`. To opt in through the API, set `config.valueMode` to `expression` and supply the template in `config.value`. Incomplete drafts can be saved. Publication and preview validate syntax and graph references. Missing fields, skipped ancestors and incompatible runtime values fail the node.

## Package API

```ts
import { evaluateExpression, validateExpression } from "@workflow/expressions";

const source = "{{ $json.items[0].price }}";
validateExpression(source, ["order"]);
const price = evaluateExpression(source, {
  json: { items: [{ price: 12 }] },
  execution: { id: "run-1" },
});
```

`validateExpression` accepts an optional list of allowed ancestor IDs. The runtime supplies a scoped `node(id)` resolver. `expressionSuggestions` builds references from IDs and labels. Invalid syntax and missing values throw `ExpressionError`.

The grammar permits path reads only. It rejects function calls, operators, arbitrary globals, inherited properties, accessors and prototype-related keys. Limits are 4,096 source characters, 32 references, 32 path steps per reference and 65,536 characters of interpolated text. Set Field limits expression results to 12 nesting levels and 262,144 serialized characters for the outgoing object.

Run `bun run --cwd packages/expressions test` to test the parser and evaluator.

Expand editor opens CodeMirror. Use Ctrl+Space for field and function suggestions. Drag a recorded field or click to insert. The shared parser accepts one function around a single reference, for example `{{ upper($json.name) }}`. Use lower, upper or trim on strings and length on arrays or strings (Unicode code points). Arbitrary calls and nested functions are invalid. Deploy matching worker, API and web versions together.
