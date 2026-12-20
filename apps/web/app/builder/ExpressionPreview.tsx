import {
  Button,
  NativeSelect,
  NativeSelectOption,
  Switch,
  Textarea,
} from "@workflow/ui";
import { RotateCcw } from "lucide-react";
import { upstreamNodes } from "./expression-editor";
import { type PreviewState, previewExpression } from "./expression-preview";
import s from "./expression-preview.module.css";
import type { Draft } from "./graph";
import { useBuilderStore } from "./useBuilderStore";

export function ExpressionPreview({
  nodeId,
  graph,
  value,
}: {
  nodeId: string;
  graph: Pick<Draft, "nodes" | "edges">;
  value: string;
}) {
  const state = useBuilderStore((s) => s.preview);
  const { setPreview, clearPreview } = useBuilderStore((s) => s.actions);
  const trigger =
    graph.nodes.find((n) => n.data.kind === "manual")?.data.config.json ?? "{}";
  const sample = state.sample ?? trigger;
  const snapshot = state.source === "sample" ? undefined : state[state.source];
  const preview = previewExpression(
    value,
    nodeId,
    upstreamNodes(nodeId, graph).map((n) => n.id),
    snapshot ?? sample,
    state.overrideInput ? sample : undefined,
  );
  return (
    <section className={s.panel} aria-label="Expression preview">
      <div className={s.line}>
        <strong>Live preview</strong>
        {preview.type && <span className={s.type}>{preview.type}</span>}
        {(state.test || state.history || state.sample !== undefined) && (
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            title="Clear preview data"
            aria-label="Clear preview data"
            onClick={clearPreview}
          >
            <RotateCcw />
          </Button>
        )}
      </div>
      <NativeSelect
        aria-label="Preview source"
        value={state.source}
        onChange={(event) =>
          setPreview({ source: event.target.value as PreviewState["source"] })
        }
      >
        <NativeSelectOption value="sample">Sample input</NativeSelectOption>
        {state.test && (
          <NativeSelectOption value="test">
            {state.test.label}
          </NativeSelectOption>
        )}
        {state.history && (
          <NativeSelectOption value="history">
            {state.history.label}
          </NativeSelectOption>
        )}
      </NativeSelect>
      <div role="status" aria-live="polite">
        {preview.error ? (
          <p className={s.error}>{preview.error}</p>
        ) : (
          <pre>{preview.text}</pre>
        )}
        {preview.truncated && <small>Showing the first 4,096 characters</small>}
      </div>
      {snapshot && (
        <div className={s.line}>
          <Switch
            id="override-preview-input"
            size="sm"
            checked={!!state.overrideInput}
            onCheckedChange={(overrideInput) => setPreview({ overrideInput })}
          />
          <label htmlFor="override-preview-input">
            Use sample for <code>$json</code>
          </label>
        </div>
      )}
      {snapshot && !state.overrideInput ? (
        <details key="recorded">
          <summary>Recorded input</summary>
          <pre>
            {JSON.stringify(snapshot.inputs.get(nodeId), null, 2)?.slice(
              0,
              4096,
            ) ?? "No recorded input"}
          </pre>
          <small>
            Snapshot from {snapshot.label}. Later edits do not update this
            input.
          </small>
        </details>
      ) : (
        <details key="sample">
          <summary>Edit sample JSON</summary>
          <Textarea
            aria-label="Sample input JSON"
            spellCheck={false}
            className="font-mono min-h-28 max-h-60"
            value={sample}
            maxLength={65536}
            onChange={(event) => setPreview({ sample: event.target.value })}
          />
          <small>
            Edits stay in this tab and apply to all expression previews.{" "}
            {snapshot
              ? "Node outputs and execution ID still come from the selected snapshot."
              : "Starts with trigger JSON. The sample execution ID is “sample”."}
          </small>
        </details>
      )}
      <small>
        {snapshot
          ? "Use a field path such as {{ $json.total }}."
          : "Use Test or choose “Use for previews” in History to read upstream outputs."}
      </small>
    </section>
  );
}
