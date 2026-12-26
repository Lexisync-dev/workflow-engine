import { ItemError, loopItems } from "@workflow/items";
import {
  checkJson,
  type LoopStep,
  loopOperations,
  loopOptions,
  loopSteps,
  maxLoopSteps,
  ValidationError,
} from "@workflow/node-definitions";
import {
  Button,
  Input,
  Label,
  NativeSelect,
  NativeSelectOption,
} from "@workflow/ui";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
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
  collectionInput,
} from "./collection-preview";
import s from "./switch.module.css";

function preview(
  props: CollectionProps,
  data: ReturnType<typeof previewSource>,
) {
  let fields: string[] = [];
  try {
    const input = collectionInput(props, data);
    checkJson(input);
    fields = collectionFields(input).filter((field) => !field.startsWith("{{"));
    const options = loopOptions(props.node.data.config);
    const out = loopItems(input, options);
    checkJson(out);
    const sample = JSON.stringify(out.items.slice(0, 3), null, 2);
    const batches = Math.ceil(input.count / options.batchSize);
    return {
      fields,
      content: (
        <>
          <strong aria-live="polite">
            {out.count} {out.count === 1 ? "item" : "items"} · {batches}{" "}
            {batches === 1 ? "batch" : "batches"}
          </strong>
          {out.count ? (
            <pre>
              {sample.length > 2048 ? `${sample.slice(0, 2048)}…` : sample}
            </pre>
          ) : (
            <small>Empty collection. No steps run.</small>
          )}
          {out.count > 3 && <small>First 3 results shown.</small>}
        </>
      ),
    };
  } catch (error) {
    return {
      fields,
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

export function LoopSettings(props: CollectionProps) {
  const { node, graph, change } = props;
  const id = useId();
  const state = useBuilderStore((s) => s.preview);
  const data = previewSource(
    state,
    graph.nodes.find((n) => n.data.kind === "manual")?.data.config.json ?? "{}",
  );
  const { fields, content } = preview(props, data);
  const steps = loopSteps(node.data.config.steps);
  const save = (next: LoopStep[]) => change(JSON.stringify(next));
  const update = (i: number, patch: Partial<LoopStep>) =>
    save(steps.map((step, j) => (i === j ? { ...step, ...patch } : step)));
  function move(i: number, to: number) {
    const next = [...steps];
    next.splice(to, 0, ...next.splice(i, 1));
    save(next);
  }
  return (
    <section className={s.rules} aria-label="Loop body">
      <datalist id={id}>
        {fields
          .filter((f) => !f.includes("."))
          .map((f) => (
            <option key={f} value={f} />
          ))}
      </datalist>
      <datalist id={`${id}-values`}>
        {["$item", "$index", "$batch", ...fields.map((f) => `$item.${f}`)].map(
          (ref) => (
            <option key={ref} value={`{{ ${ref} }}`} />
          ),
        )}
      </datalist>
      <strong>For each item</strong>
      {steps.map((step, i) => (
        <div key={step.id} className={s.rule}>
          <div className={s.heading}>
            <span>Step {i + 1}</span>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              disabled={!i}
              aria-label={`Move step ${i + 1} up`}
              onClick={() => move(i, i - 1)}
            >
              <ArrowUp />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              disabled={i === steps.length - 1}
              aria-label={`Move step ${i + 1} down`}
              onClick={() => move(i, i + 1)}
            >
              <ArrowDown />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              disabled={steps.length === 1}
              aria-label={`Remove step ${i + 1}`}
              onClick={() => save(steps.filter((_, j) => i !== j))}
            >
              <Trash2 />
            </Button>
          </div>
          <NativeSelect
            className="w-full"
            aria-label={`Step ${i + 1} operation`}
            value={step.operation}
            onChange={(e) =>
              update(i, { operation: e.target.value as LoopStep["operation"] })
            }
          >
            {Object.entries(loopOperations).map(([value, label]) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {step.operation !== "replace" && (
            <>
              <Label htmlFor={`${id}-field-${i}`}>Target field</Label>
              <Input
                id={`${id}-field-${i}`}
                list={id}
                value={step.field}
                maxLength={80}
                onChange={(e) => update(i, { field: e.target.value })}
              />
            </>
          )}
          <Label htmlFor={`${id}-value-${i}`}>Value or reference</Label>
          <Input
            id={`${id}-value-${i}`}
            list={`${id}-values`}
            value={step.value}
            maxLength={512}
            onChange={(e) => update(i, { value: e.target.value })}
          />
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        disabled={steps.length >= maxLoopSteps}
        onClick={() =>
          save([
            ...steps,
            {
              id: crypto.randomUUID(),
              operation: "set",
              field: "",
              value: "{{ $index }}",
            },
          ])
        }
      >
        <Plus />
        Add step
      </Button>
      <section className={panel.panel} aria-label="Loop preview">
        <strong>Live preview</strong>
        <PreviewSourceSelect />
        {content}
        <PreviewInput nodeId={node.id} data={data} />
      </section>
    </section>
  );
}
