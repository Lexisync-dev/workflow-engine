import { ItemError, readCollection, splitOut } from "@workflow/items";
import {
  definitions,
  groupKeys,
  type NodeDefinition,
  type TransformKind,
  transform,
  ValidationError,
} from "@workflow/node-definitions";
import {
  Button,
  Input,
  Label,
  NativeSelect,
  NativeSelectOption,
} from "@workflow/ui";
import { Plus, Trash2 } from "lucide-react";
import { useId } from "react";
import {
  PreviewInput,
  PreviewSourceSelect,
} from "../expressions/ExpressionPreview";
import { previewSource } from "../expressions/expression-preview";
import panel from "../expressions/expression-preview.module.css";
import { useBuilderStore } from "../stores/useBuilderStore";
import {
  type CollectionProps,
  collectionFields,
  transformInput,
} from "./collection-preview";
import s from "./switch.module.css";

type Props = Pick<CollectionProps, "node" | "graph"> & {
  kind: TransformKind;
  change: (config: Record<string, string>) => void;
};
function preview(props: Props, data: ReturnType<typeof previewSource>) {
  const { kind, node } = props;
  const { config } = node.data;
  let fields: string[] = [];
  try {
    const input = transformInput(props, data);
    const single = config.scope === "object";
    const rows = single ? splitOut([input]) : readCollection(input);
    fields = collectionFields(rows, kind === "flatten").filter(
      (k) => !k.startsWith("{{") || (kind === "flatten" && k === "{{ $item }}"),
    );
    const output = transform(kind, config, input);
    const result = single ? undefined : readCollection(output);
    const sample = JSON.stringify(
      result ? result.items.slice(0, 3) : output,
      null,
      2,
    );
    return {
      fields,
      content: (
        <>
          {result && (
            <strong>
              {rows.count} in · {result.count}{" "}
              {kind === "groupBy"
                ? result.count === 1
                  ? "group"
                  : "groups"
                : "out"}
            </strong>
          )}
          <pre>
            {sample.length > 2048 ? `${sample.slice(0, 2048)}…` : sample}
          </pre>
          {result && result.count > 3 && <small>First 3 results shown.</small>}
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
            : "Check the sample or choose a recorded run."}
        </small>
      ),
    };
  }
}
function visible(key: string, { operation, mode }: Record<string, string>) {
  switch (key) {
    case "amount":
    case "unit":
      return operation === "shift";
    case "find":
      return operation === "split" || operation === "replace";
    case "replacement":
      return operation === "replace";
    case "start":
    case "end":
      return operation === "slice";
    case "separator":
      return mode === "object";
    case "field":
      return mode !== "object";
    default:
      return true;
  }
}

function GroupFields({
  raw,
  list,
  save,
}: {
  raw: string;
  list: string;
  save: (value: string) => void;
}) {
  const keys = groupKeys(raw);
  function update(i: number, patch: Partial<(typeof keys)[number]>) {
    save(
      JSON.stringify(
        keys.map((key, j) => (i === j ? { ...key, ...patch } : key)),
      ),
    );
  }
  return (
    <>
      {keys.map(({ id, field, name }, i) => (
        <div className={s.rule} key={id}>
          <div className={s.heading}>
            <Label htmlFor={`${list}-field-${i}`}>Group field {i + 1}</Label>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove group field ${i + 1}`}
              disabled={keys.length === 1}
              onClick={() =>
                save(JSON.stringify(keys.filter((_, j) => i !== j)))
              }
            >
              <Trash2 />
            </Button>
          </div>
          <Input
            id={`${list}-field-${i}`}
            maxLength={512}
            list={list}
            value={field}
            onChange={(e) => update(i, { field: e.target.value })}
          />
          <Label htmlFor={`${list}-name-${i}`}>Output name {i + 1}</Label>
          <Input
            id={`${list}-name-${i}`}
            maxLength={64}
            value={name}
            onChange={(e) => update(i, { name: e.target.value })}
          />
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        disabled={keys.length >= 8}
        onClick={() =>
          save(
            JSON.stringify([
              ...keys,
              {
                id: crypto.randomUUID(),
                field: "",
                name: `key${keys.length + 1}`,
              },
            ]),
          )
        }
      >
        <Plus />
        Add group field
      </Button>
    </>
  );
}

export function TransformSettings(props: Props) {
  const { node, kind, graph, change } = props;
  const { config } = node.data;
  const definition: NodeDefinition = definitions[kind];
  const list = useId();
  const state = useBuilderStore((s) => s.preview);
  const data = previewSource(
    state,
    graph.nodes.find((n) => n.data.kind === "manual")?.data.config.json ?? "{}",
  );
  const { fields, content } = preview(props, data);
  return (
    <section className={s.rules} aria-label={`${definition.name} settings`}>
      <datalist id={list}>
        {fields.map((field) => (
          <option key={field} value={field} />
        ))}
      </datalist>
      {definition.properties.map(({ key, label, options }) => {
        if (!visible(key, config)) return null;
        const id = `${list}-${key}`;
        const set = (value: string) => change({ ...config, [key]: value });
        if (key === "keys")
          return (
            <GroupFields key={key} raw={config[key]} list={list} save={set} />
          );
        return (
          <div key={key} className={s.rules}>
            <Label htmlFor={id}>{label}</Label>
            {options ? (
              <NativeSelect
                className="w-full"
                id={id}
                value={config[key]}
                onChange={(e) => set(e.target.value)}
              >
                {Object.entries(options).map(([value, text]) => (
                  <NativeSelectOption key={value} value={value}>
                    {text}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            ) : (
              <Input
                id={id}
                list={key === "field" ? list : undefined}
                inputMode={
                  ["depth", "maxSize"].includes(key) ? "numeric" : "text"
                }
                value={config[key]}
                maxLength={512}
                onChange={(e) => set(e.target.value)}
              />
            )}
          </div>
        );
      })}
      <section
        className={panel.panel}
        aria-label={`${definition.name} preview`}
      >
        <strong>Live preview</strong>
        <PreviewSourceSelect />
        <div aria-live="polite">{content}</div>
        <PreviewInput nodeId={node.id} data={data} />
      </section>
    </section>
  );
}
