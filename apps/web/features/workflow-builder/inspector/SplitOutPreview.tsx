import { evaluateExpression, validateExpression } from "@workflow/expressions";
import { ItemError, splitOut } from "@workflow/items";
import { checkJson, object, ValidationError } from "@workflow/node-definitions";
import {
  PreviewInput,
  PreviewSourceSelect,
} from "../expressions/ExpressionPreview";
import { referenceOptions } from "../expressions/expression-editor";
import {
  previewContext,
  previewSource,
} from "../expressions/expression-preview";
import s from "../expressions/expression-preview.module.css";
import type { Draft, Tile } from "../model/graph";
import { useBuilderStore } from "../stores/useBuilderStore";
import { transformInput } from "./collection-preview";

type Props = { node: Tile; graph: Pick<Draft, "nodes" | "edges"> };

function preview(
  { node, graph }: Props,
  data: ReturnType<typeof previewSource>,
) {
  const { value, valueMode } = node.data.config;
  try {
    const context = previewContext(node.id, data.source, data.override);
    const edge = graph.edges.find((e) => e.target === node.id);
    const parent = graph.nodes.find((n) => n.id === edge?.source);
    const mapped =
      parent?.data.kind === "text" || parent?.data.kind === "dateTime";
    const source =
      mapped && !data.snapshot
        ? { ...context, json: transformInput({ node, graph }, data) }
        : context;
    let array: Parameters<typeof splitOut>[0];
    if (valueMode === "expression") {
      validateExpression(value, referenceOptions(node.id, graph).ancestors);
      array = evaluateExpression(value, source);
    } else {
      const input = source.json;
      array =
        object(input) && Object.hasOwn(input, value) ? input[value] : undefined;
    }
    const out = splitOut(array);
    checkJson(out);
    const sample = JSON.stringify(out.items.slice(0, 3), null, 2);
    return (
      <>
        <strong>
          {out.count} {out.count === 1 ? "item" : "items"}
        </strong>
        {out.count ? (
          <pre>
            {sample.length > 2048 ? `${sample.slice(0, 2048)}…` : sample}
          </pre>
        ) : (
          <small>The next node receives an empty collection.</small>
        )}
        {out.count > 3 && <small>Showing the first 3 items.</small>}
      </>
    );
  } catch (error) {
    return (
      <small>
        {error instanceof ItemError || error instanceof ValidationError
          ? error.message
          : "Check the preview input and array source."}
      </small>
    );
  }
}

export function SplitOutPreview(props: Props) {
  const state = useBuilderStore((s) => s.preview);
  const { node, graph } = props;
  const data = previewSource(
    state,
    graph.nodes.find((n) => n.data.kind === "manual")?.data.config.json ?? "{}",
  );
  return (
    <section className={s.panel} aria-label="Split Out preview">
      <strong>Collection preview</strong>
      {node.data.config.valueMode !== "expression" && (
        <>
          <PreviewSourceSelect />
          <PreviewInput nodeId={node.id} data={data} />
        </>
      )}
      <div aria-live="polite">{preview(props, data)}</div>
    </section>
  );
}
