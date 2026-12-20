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
