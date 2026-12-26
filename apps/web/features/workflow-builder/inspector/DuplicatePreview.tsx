import { ItemError, removeDuplicates } from "@workflow/items";
import {
  checkJson,
  duplicateOptions,
  maxDuplicateFields,
  ValidationError,
} from "@workflow/node-definitions";
import {
  Label,
  NativeSelect,
  NativeSelectOption,
  Textarea,
} from "@workflow/ui";
import { useId } from "react";
import {
  PreviewInput,
  PreviewSourceSelect,
} from "../expressions/ExpressionPreview";
import { previewSource } from "../expressions/expression-preview";
import panel from "../expressions/expression-preview.module.css";
import { useBuilderStore } from "../stores/useBuilderStore";
import { CollectionSample } from "./CollectionSample";
import {
  type CollectionProps,
  collectionFields,
  collectionInput,
} from "./collection-preview";

function preview(
  props: CollectionProps,
  data: ReturnType<typeof previewSource>,
) {
  let options: string[] = [];
  try {
    const input = collectionInput(props, data);
    checkJson(input);
    options = collectionFields(input);
    const { out, missing } = removeDuplicates(
      input,
      duplicateOptions(props.node.data.config),
    );
    const kept = new Set(out.items.map((item) => item.index));
    const removed = input.items.filter((item) => !kept.has(item.index));
    return {
      options,
      content: (
        <>
          <strong aria-live="polite">
            {out.count} kept · {removed.length} removed
          </strong>
          {missing.length > 0 && (
            <small>
              Kept {missing.length} with missing fields. Source indexes:{" "}
              {missing.slice(0, 8).join(", ")}
              {missing.length > 8 ? "…" : ""}
            </small>
          )}
          <CollectionSample items={out.items} label="Kept" />
          <CollectionSample items={removed} label="Removed" />
        </>
      ),
    };
  } catch (error) {
    return {
      options,
      content: (
        <small role="status">
          {error instanceof ValidationError || error instanceof ItemError
            ? error.message
            : "Check the sample input or select a recorded run."}
        </small>
      ),
    };
  }
}
export function DuplicatePreview(props: CollectionProps) {
  const id = useId();
  const { node, graph, change } = props;
  const { fields, compare } = node.data.config;
  const state = useBuilderStore((s) => s.preview);
  const data = previewSource(
    state,
    graph.nodes.find((n) => n.data.kind === "manual")?.data.config.json ?? "{}",
  );
  const { options, content } = preview(props, data);
  const selected = fields
    .split(/\r?\n/)
    .map((field) => field.trim())
    .filter(Boolean);
  return (
    <>
      {compare === "fields" && (
        <section className={panel.panel}>
          <Label htmlFor={id}>Comparison fields</Label>
          <Textarea
            id={id}
            className="font-mono"
            value={fields}
            maxLength={8192}
            placeholder="customer.id"
            onChange={(e) => change(e.target.value)}
          />
          <small>
            One field per line, up to {maxDuplicateFields}. Nested paths and
            item references are supported.
          </small>
          {options.length > 0 && (
            <NativeSelect
              aria-label="Add comparison field"
              value=""
              disabled={selected.length >= maxDuplicateFields}
              onChange={(e) => change([...selected, e.target.value].join("\n"))}
            >
              <NativeSelectOption value="" disabled>
                Add field from input
              </NativeSelectOption>
              {options.map((field) => (
                <NativeSelectOption
                  key={field}
                  value={field}
                  disabled={selected.includes(field)}
                >
                  {field}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </section>
      )}
      <section className={panel.panel} aria-label="Remove Duplicates preview">
        <strong>Live preview</strong>
        <PreviewSourceSelect />
        {content}
        <PreviewInput nodeId={node.id} data={data} />
      </section>
    </>
  );
}
