import { NativeSelect, NativeSelectOption } from "@workflow/ui";
import { useState } from "react";
import { DataViewer } from "../data-viewer/DataViewer";
import { PreviewInput } from "../expressions/ExpressionPreview";
import { referenceOptions } from "../expressions/expression-editor";
import { previewSource } from "../expressions/expression-preview";
import type { Tile } from "../model/graph";

import { useBuilderStore } from "../stores/useBuilderStore";

export function useNodeInput(node: Tile) {
  const id = node.id;
  const nodes = useBuilderStore((s) => s.nodes);
  const edges = useBuilderStore((s) => s.edges);
  const state = useBuilderStore((s) => s.preview);
  const trigger =
    nodes.find((n) => n.data.kind === "manual")?.data.config.json ?? "{}";
  const data = previewSource(state, trigger);
  const [source, choose] = useState("");
  const { upstream } = referenceOptions(id, { nodes, edges });
  const snapshot = data.snapshot;
  const available = upstream.filter(
    (n) => snapshot?.ports?.has(n.id) || snapshot?.outputs.has(n.id),
  );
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
  const ports = selected && snapshot?.ports?.get(selected.id);
  const value = selected ? snapshot?.outputs.get(selected.id) : input;

  return { id, snapshot, data, selected, choose, available, ports, value };
}

export function NodeInput({
  input,
}: {
  input: ReturnType<typeof useNodeInput>;
}) {
  const { id, snapshot, data, selected, choose, available, ports, value } =
    input;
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
      {ports && value === undefined ? (
        Object.entries(ports).map(([port, item]) => (
          <DataViewer key={port} value={item} label={port} />
        ))
      ) : value === undefined ? (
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
