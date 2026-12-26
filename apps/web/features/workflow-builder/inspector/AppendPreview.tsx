import { ItemError } from "@workflow/items";
import { ValidationError } from "@workflow/node-definitions";
import {
  PreviewInput,
  PreviewSourceSelect,
} from "../expressions/ExpressionPreview";
import { previewSource } from "../expressions/expression-preview";
import s from "../expressions/expression-preview.module.css";
import { useBuilderStore } from "../stores/useBuilderStore";
import {
  appendBranches,
  appendPreview,
  type CollectionProps,
} from "./collection-preview";

type Props = Pick<CollectionProps, "node" | "graph">;
function preview(props: Props, data: ReturnType<typeof previewSource>) {
  try {
    const out = appendPreview(props, data);
    const sample = JSON.stringify(out.items.slice(0, 3), null, 2);
    return (
      <>
        <strong>
          {out.count} {out.count === 1 ? "item" : "items"}
        </strong>
        {out.count > 0 && (
          <pre>
            {sample.length > 2048 ? `${sample.slice(0, 2048)}…` : sample}
          </pre>
        )}
        {out.count > 3 && <small>Showing the first 3 items.</small>}
      </>
    );
  } catch (error) {
    return (
      <small role="status">
        {data.snapshot
          ? "No recorded output for this node."
          : error instanceof ItemError || error instanceof ValidationError
            ? error.message
            : "Check the sample input or select a recorded run."}
      </small>
    );
  }
}
export function AppendPreview(props: Props) {
  const state = useBuilderStore((s) => s.preview);
  const { graph, node } = props;
  const data = previewSource(
    state,
    graph.nodes.find((n) => n.data.kind === "manual")?.data.config.json ?? "{}",
  );
  const branches = appendBranches(props);
  return (
    <section className={s.panel} aria-label="Append Collections preview">
      <strong>Connected branches</strong>
      {branches.map(({ id, source, sourceHandle }, i) => (
        <small key={id}>
          {i + 1}. {graph.nodes.find((n) => n.id === source)?.data.label} ·{" "}
          {source}
          {sourceHandle !== "out" && sourceHandle ? ` · ${sourceHandle}` : ""}
        </small>
      ))}
      <PreviewSourceSelect />
      <strong>{data.snapshot ? "Recorded output" : "Live preview"}</strong>
      <div aria-live="polite">{preview(props, data)}</div>
      {!data.snapshot && <PreviewInput nodeId={node.id} data={data} />}
    </section>
  );
}
