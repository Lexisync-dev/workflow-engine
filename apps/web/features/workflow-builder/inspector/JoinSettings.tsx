import { ItemError } from "@workflow/items";
import {
  checkJson,
  definitions,
  joinPlan,
  type NodeDefinition,
  ValidationError,
} from "@workflow/node-definitions";
import { Input, Label, NativeSelect, NativeSelectOption } from "@workflow/ui";
import { useId } from "react";
import form from "../builder.module.css";
import {
  PreviewInput,
  PreviewSourceSelect,
} from "../expressions/ExpressionPreview";
import { previewSource } from "../expressions/expression-preview";
import s from "../expressions/expression-preview.module.css";
import { useBuilderStore } from "../stores/useBuilderStore";
import {
  type CollectionProps,
  collectionFields,
  joinPreviewInputs,
} from "./collection-preview";

type Props = Pick<CollectionProps, "node" | "graph"> & {
  change: (config: Record<string, string>) => void;
};

function preview(props: Props, data: ReturnType<typeof previewSource>) {
  const fields = new Map<string, string[]>();
  try {
    const inputs = joinPreviewInputs(props, data);
    for (const { port, value } of inputs)
      fields.set(
        `${port}Key`,
        collectionFields(value).filter((key) => key !== "{{ $item }}"),
      );
    const plan = joinPlan(props.node.data.config, inputs);
    const out = plan.output();
    checkJson(out);
    const { pairs, unmatchedLeft, unmatchedRight } = plan.counts;
    const text = JSON.stringify(out.items.slice(0, 3), null, 2);
    return {
      fields,
      content: (
        <>
          <strong>
            {out.count} {out.count === 1 ? "row" : "rows"} · {pairs}{" "}
            {pairs === 1 ? "pair" : "pairs"}
          </strong>
          <small>
            Unmatched · Left {unmatchedLeft} · Right {unmatchedRight}
          </small>
          {out.count > 0 && (
            <pre>{text.length > 2048 ? `${text.slice(0, 2048)}…` : text}</pre>
          )}
          {out.count > 3 && <small>First 3 rows shown.</small>}
        </>
      ),
    };
  } catch (error) {
    return {
      fields,
      content: (
        <small role="status">
          {error instanceof ItemError || error instanceof ValidationError
            ? error.message
            : "Check sample JSON or select a recorded run."}
        </small>
      ),
    };
  }
}
export function JoinSettings(props: Props) {
  const { node, graph, change } = props;
  const prefix = useId();
  const state = useBuilderStore((s) => s.preview);
  const data = previewSource(
    state,
    graph.nodes.find((n) => n.data.kind === "manual")?.data.config.json ?? "{}",
  );
  const { fields, content } = preview(props, data);
  const definition: NodeDefinition = definitions.join;
  return (
    <>
      {definition.properties.map(({ key, label, options }) => {
        const id = `${prefix}-${key}`;
        const values = fields.get(key);
        const update = (value: string) =>
          change({ ...node.data.config, [key]: value });
        const edge = graph.edges.find(
          (e) => e.target === node.id && `${e.targetHandle}Key` === key,
        );
        const parent = graph.nodes.find((n) => n.id === edge?.source);
        return (
          <div key={key} className={form.field}>
            <Label htmlFor={id}>{label}</Label>
            {parent && (
              <small className={form.hint}>
                {parent.data.label || parent.id}
              </small>
            )}
            {options ? (
              <NativeSelect
                id={id}
                value={node.data.config[key]}
                className="w-full"
                onChange={(e) => update(e.target.value)}
              >
                {Object.entries(options).map(([value, text]) => (
                  <NativeSelectOption value={value} key={value}>
                    {text}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            ) : (
              <>
                <Input
                  id={id}
                  list={values ? `${id}-fields` : undefined}
                  maxLength={key === "limit" ? 4 : 512}
                  inputMode={key === "limit" ? "numeric" : "text"}
                  value={node.data.config[key]}
                  onChange={(e) => update(e.target.value)}
                />
                {values && (
                  <datalist id={`${id}-fields`}>
                    {values.map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                )}
              </>
            )}
          </div>
        );
      })}
      <section aria-label="Join preview" className={s.panel}>
        <strong>Live preview</strong>
        <PreviewSourceSelect />
        <div aria-live="polite">{content}</div>
        {!data.snapshot && <PreviewInput nodeId={node.id} data={data} />}
      </section>
    </>
  );
}
