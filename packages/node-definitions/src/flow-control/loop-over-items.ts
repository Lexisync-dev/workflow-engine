import {
  ItemError,
  type LoopOptions,
  maxCollectionBytes,
  maxItems,
} from "@workflow/items";
import type { Json } from "@workflow/types";
import { reference } from "../core/item-field";
import type { NodeDefinition } from "../core/node-definition";
import { checkJson, invalid, object, parse } from "../core/validation";

export const loopOperations = {
  set: "Set field",
  add: "Add",
  subtract: "Subtract",
  multiply: "Multiply",
  replace: "Replace item",
};
export type LoopStep = {
  id: string;
  operation: keyof typeof loopOperations;
  field: string;
  value: string;
};
export const maxLoopSteps = 8;
export const defaultLoopStep: LoopStep = {
  id: "first",
  operation: "replace",
  field: "",
  value: "{{ $item }}",
};

export function loopSteps(raw: unknown): LoopStep[] {
  if (typeof raw !== "string" || raw.length > 32000)
    invalid("Invalid loop steps.");
  const steps = parse(raw);
  if (!Array.isArray(steps) || !steps.length || steps.length > maxLoopSteps)
    invalid(`Use 1–${maxLoopSteps} steps.`);
  const ids = new Set<string>();
  return steps.map((step) => {
    if (
      !object(step) ||
      Object.keys(step).length !== 4 ||
      typeof step.id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,64}$/.test(step.id) ||
      ids.has(step.id) ||
      typeof step.operation !== "string" ||
      !Object.hasOwn(loopOperations, step.operation) ||
      typeof step.field !== "string" ||
      step.field.length > 80 ||
      typeof step.value !== "string" ||
      step.value.length > 512
    )
      invalid("Invalid loop step or duplicate ID.");
    checkJson(step);
    ids.add(step.id);
    return {
      id: step.id,
      operation: step.operation as LoopStep["operation"],
      field: step.field,
      value: step.value,
    };
  });
}

function compileStep({ operation, field, value }: LoopStep) {
  if (
    operation !== "replace" &&
    (!field.trim() || ["__proto__", "prototype", "constructor"].includes(field))
  )
    invalid("Choose a writable top-level field.");
  const text = value.trim();
  const batchRef = /^\{\{\s*\$batch\s*\}\}$/.test(text);
  const read = !batchRef && text.startsWith("{{") ? reference(text) : undefined;
  const fixed = parse(value);
  if (!read && !batchRef) {
    checkJson(fixed);
    if (
      operation !== "replace" &&
      operation !== "set" &&
      typeof fixed !== "number"
    )
      invalid("Enter a number or an item reference.");
  }
  return (json: Json, index: number, batch: number): Json => {
    const operand = batchRef ? batch : read ? read(json, index) : fixed;
    if (operand === undefined)
      throw new ItemError(`Missing value at item ${index}.`);
    if (operation === "replace") return operand;
    if (!object(json))
      throw new ItemError(`Expected an object at item ${index}.`);
    if (operation === "set") return { ...json, [field]: operand };
    const current = json[field];
    if (typeof current !== "number" || typeof operand !== "number")
      throw new ItemError(`Expected numbers at item ${index}.`);
    return {
      ...json,
      [field]:
        operation === "multiply"
          ? current * operand
          : operation === "add"
            ? current + operand
            : current - operand,
    };
  };
}

export function loopOptions({
  batchSize,
  steps,
}: Record<string, unknown>): LoopOptions {
  if (
    typeof batchSize !== "string" ||
    !/^\d+$/.test(batchSize) ||
    Number(batchSize) < 1 ||
    Number(batchSize) > maxItems
  )
    invalid(`Enter a batch size from 1 to ${maxItems}.`);
  const operations = loopSteps(steps).map(compileStep);
  return {
    batchSize: Number(batchSize),
    apply: ({ json, index }, batch) => {
      let value = json;
      for (const op of operations) {
        value = op(value, index, batch);
        checkJson(value);
        if (JSON.stringify(value).length > maxCollectionBytes)
          throw new ItemError("Loop item is too large.");
      }
      return value;
    },
  };
}

export const loopDefinition = {
  type: "loopOverItems",
  category: "flow-control",
  name: "Loop Over Items",
  version: 1,
  color: "#4265ae",
  defaults: { batchSize: "10", steps: JSON.stringify([defaultLoopStep]) },
  properties: [
    { key: "batchSize", control: "integer", label: "Batch size" },
    { key: "steps", collection: "steps", label: "Steps" },
  ],
  ports: ["out"],
  hint: "Each step sees the previous result. Use {{ $item.total }}, {{ $index }} or {{ $batch }}. The next canvas node receives the combined collection once.",
  validate(config) {
    loopOptions(config);
  },
} satisfies NodeDefinition;
