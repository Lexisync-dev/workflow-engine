import type { NodeProperty } from "@workflow/node-definitions";
import {
  Input,
  Label,
  NativeSelect,
  NativeSelectOption,
  Textarea,
} from "@workflow/ui";
import s from "../builder.module.css";
import { ExpressionField } from "../expressions/ExpressionField";
import { WebhookCredential } from "../integrations/WebhookPanel";
import type { Draft } from "../model/graph";

export function visibleProperty(
  property: NodeProperty,
  config: Record<string, string>,
) {
  const rule = property.when;
  return !rule || rule.values.includes(config[rule.key]);
}
export function PropertyField({
  property,
  config,
  nodeId,
  graph,
  change,
}: {
  property: NodeProperty;
  config: Record<string, string>;
  nodeId?: string;
  graph: Pick<Draft, "nodes" | "edges">;
  change: (value: string) => void;
}) {
  if (!visibleProperty(property, config)) return null;
  const { key, label, multiline, options, expressionMode, control } = property;
  const value = config[key] ?? "";
  if (control === "webhookCredential")
    return <WebhookCredential value={value} change={change} />;
  const id = `setting-${key}`;
  const numeric = control === "integer";
  const error =
    numeric && !/^\d+$/.test(value)
      ? "Enter a non-negative whole number."
      : undefined;
  const props = {
    id,
    value,
    onChange: (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => change(e.target.value),
  };
  const expression =
    expressionMode && config[expressionMode] === "expression" && nodeId;
  return (
    <div className={s.field}>
      <Label htmlFor={id}>{label}</Label>
      {options ? (
        <NativeSelect {...props} className="w-full">
          {Object.entries(options).map(([v, text]) => (
            <NativeSelectOption value={v} key={v}>
              {text}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      ) : expression ? (
        <ExpressionField
          key={nodeId}
          nodeId={expression}
          graph={graph}
          value={value}
          change={change}
        />
      ) : numeric ? (
        <Input
          {...props}
          inputMode="numeric"
          pattern="[0-9]*"
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        />
      ) : multiline ? (
        <Textarea className="min-h-36 font-mono" {...props} />
      ) : (
        <Input {...props} />
      )}
      {error && (
        <small id={`${id}-error`} className="text-destructive">
          {error}
        </small>
      )}
    </div>
  );
}
