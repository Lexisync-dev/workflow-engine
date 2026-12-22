import { NativeSelect, NativeSelectOption } from "@workflow/ui";
import { useState } from "react";
import { DataViewer } from "./DataViewer";
import { PreviewInput } from "./ExpressionPreview";
import { referenceOptions } from "./expression-editor";
import { previewSource } from "./expression-preview";
import { useBuilderStore } from "./useBuilderStore";

export function NodeInput({ id }: { id: string }) {
  const nodes = useBuilderStore((s) => s.nodes);
  const edges = useBuilderStore((s) => s.edges);
  const state = useBuilderStore((s) => s.preview);
  const trigger =
    nodes.find((n) => n.data.kind === "manual")?.data.config.json ?? "{}";
  const data = previewSource(state, trigger);
  const [source, choose] = useState("");
  const { upstream } = referenceOptions(id, { nodes, edges });
  const snapshot = data.snapshot;
  const available = upstream.filter((n) => snapshot?.outputs.has(n.id));
  const selected = available.find((n) => n.id === source);
  const named = snapshot?.namedInputs?.get(id);
  let input: unknown = snapshot?.inputs.get(id) ?? named;
  if (!snapshot || data.override !== undefined) {
    try {
      input = JSON.parse(data.override ?? data.sample);
    } catch {
      input = undefined;
    }
  }
  const value = selected ? snapshot?.outputs.get(selected.id) : input;
  return (
    <>
      {snapshot && (
        <NativeSelect
          className="w-full"
          aria-label="Inspect input source"
          value={selected?.id ?? ""}
          onChange={(e) => choose(e.target.value)}
        >
          <NativeSelectOption value="">Node input</NativeSelectOption>
          {available.map((n) => (
            <NativeSelectOption key={n.id} value={n.id}>
              {n.label || n.id}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
      {!selected && <PreviewInput nodeId={id} data={data} />}
      {value === undefined ? (
        <p>No input available. Check your sample JSON or select another run.</p>
      ) : (
        <DataViewer
          key={selected?.id ?? id}
          value={value}
          label={selected?.label || "Node input"}
        />
      )}
    </>
  );
}
