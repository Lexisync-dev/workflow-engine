import { ItemError, limitItems } from "@workflow/items";
import {
  checkJson,
  limitOptions,
  ValidationError,
} from "@workflow/node-definitions";
import {
  PreviewInput,
  PreviewSourceSelect,
} from "../expressions/ExpressionPreview";
import { previewSource } from "../expressions/expression-preview";
import panel from "../expressions/expression-preview.module.css";
import { useBuilderStore } from "../stores/useBuilderStore";
import { type CollectionProps, collectionInput } from "./collection-preview";

type Props = Pick<CollectionProps, "node" | "graph">;
function preview(props: Props, data: ReturnType<typeof previewSource>) {
  try {
    const options = limitOptions(props.node.data.config);
    const input = collectionInput(props, data);
    checkJson(input);
    const out = limitItems(input, options);
    const sample = JSON.stringify(out.items.slice(0, 3), null, 2);
    return (
      <>
        <strong aria-live="polite">
          {out.count} kept · {input.count - out.count} excluded
        </strong>
        {out.count ? (
          <pre>
            {sample.length > 2048 ? `${sample.slice(0, 2048)}…` : sample}
          </pre>
        ) : (
          <small>The next node receives an empty collection.</small>
        )}
        {out.count > 3 && <small>Showing the first 3 retained items.</small>}
      </>
    );
  } catch (error) {
    return (
      <small role="status">
        {error instanceof ValidationError || error instanceof ItemError
          ? error.message
          : "Check the sample input or select a recorded run."}
      </small>
    );
  }
}

export function LimitPreview(props: Props) {
  const state = useBuilderStore((s) => s.preview);
  const data = previewSource(
    state,
    props.graph.nodes.find((n) => n.data.kind === "manual")?.data.config.json ??
      "{}",
  );
  return (
    <section className={panel.panel} aria-label="Limit preview">
      <strong>Live preview</strong>
      <PreviewSourceSelect />
      {preview(props, data)}
      <PreviewInput nodeId={props.node.id} data={data} />
    </section>
  );
}
