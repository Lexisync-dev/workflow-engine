import {
  ExpressionEditor,
  referenceOptions,
} from "@workflow/expression-editor";
import { useMemo } from "react";
import type { Draft } from "../model/graph";
import { useBuilderStore } from "../stores/useBuilderStore";
import { ExpressionPreview } from "./ExpressionPreview";
import { previewSource } from "./expression-preview";
export function ExpressionField({
  nodeId,
  graph,
  value,
  change,
}: {
  nodeId: string;
  graph: Pick<Draft, "nodes" | "edges">;
  value: string;
  change: (value: string) => void;
}) {
  const references = useMemo(
    () => referenceOptions(nodeId, { nodes: graph.nodes, edges: graph.edges }),
    [nodeId, graph.nodes, graph.edges],
  );
  const state = useBuilderStore((s) => s.preview);
  const trigger =
    graph.nodes.find((n) => n.data.kind === "manual")?.data.config.json ?? "{}";
  const data = previewSource(state, trigger);

  const finishEdit = useBuilderStore((s) => s.actions.finishEdit);
  return (
    <ExpressionEditor
      nodeId={nodeId}
      references={references}
      data={data}
      sourceKey={state.source}
      finishEdit={finishEdit}
      value={value}
      change={change}
    >
      <ExpressionPreview
        nodeId={nodeId}
        data={data}
        ancestors={references.ancestors}
        value={value}
      />
    </ExpressionEditor>
  );
}
