import type { PlaygroundKind, PlaygroundVersion } from "@workflow/contracts";
import {
  definitions,
  hasRequestBody,
  isTransform,
  isTrigger,
  type NodeDefinition,
} from "@workflow/node-definitions";
import {
  Button,
  Input,
  Label,
  NativeSelect,
  NativeSelectOption,
  Textarea,
} from "@workflow/ui";
import { Plus, Search, Trash2, X } from "lucide-react";
import { useState } from "react";
import { AggregateSettings } from "./AggregateSettings";
import { AppendPreview } from "./AppendPreview";
import s from "./builder.module.css";
import { DuplicatePreview } from "./DuplicatePreview";
import { ErrorSettings } from "./ErrorSettings";
import { ErrorTriggerPanel, FailureSource } from "./ErrorTriggerPanel";
import { ExpressionField } from "./ExpressionField";
import { FilterRules } from "./FilterRules";
import type { Draft, Tile } from "./graph";
import { HttpSettings } from "./HttpSettings";
import { JoinSettings } from "./JoinSettings";
import { LimitPreview } from "./LimitPreview";
import { LoopSettings } from "./LoopSettings";
import { Glyph } from "./NodeGlyph";
import { SchedulePanel, ScheduleSettings } from "./SchedulePanel";
import { SortRules } from "./SortRules";
import { SplitOutPreview } from "./SplitOutPreview";
import { SwitchRules } from "./SwitchRules";
import { TransformSettings } from "./TransformSettings";
import { type PaletteDrag, usePaletteDrag } from "./usePaletteDrag";
import v from "./validation.module.css";
import { WebhookCredential, WebhookPanel } from "./WebhookPanel";

const descriptions = {
  httpRequest: "Call an approved API",
  manual: "Start with JSON",
  schedule: "Run on a schedule",
  webhook: "Receive HTTP events",
  set: "Set a value",
  math: "Calculate a value",
  splitOut: "Split an array into ordered items",
  filter: "Keep matching collection items",
  sort: "Order items by one or more fields",
  limit: "Keep the first or last collection items",
  removeDuplicates: "Deduplicate by item or matching fields",
  loopOverItems: "Process collection items in batches",
  groupBy: "Group rows by one or more fields",
  flatten: "Expand arrays or flatten nested fields",
  dateTime: "Format and shift dates in UTC",
  text: "Clean, split or extract text",
  aggregate:
    "Group items and calculate count, sum, average, minimum and maximum",
  wait: "Pause until a deadline",
  condition: "Split by rule",
  switch: "Route by ordered rules",
  join: "Match rows by fields from two collections",
  append: "Stack collection rows from multiple branches",
  merge: "Combine object fields from branches",
  errorTrigger: "React to another workflow failure",
  stopAndError: "Fail with a custom message",
  respondToWebhook: "Return JSON to the webhook caller",
  output: "Return data",
};
const groups = {
  triggers: "Triggers",
  integrations: "Integrations",
  transformations: "Transformations",
  "flow-control": "Flow control",
  outputs: "Outputs",
};

export function Palette({
  drag,
  add,
  close,
}: {
  drag: PaletteDrag;
  add: (kind: PlaygroundKind) => void;
  close: () => void;
}) {
  const [query, setQuery] = useState("");
  const { handlers, ghost } = usePaletteDrag(drag, add);
  const matches = Object.values(definitions).filter(({ name, type }) =>
    `${name} ${descriptions[type]}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <section aria-label="Node palette" className={s.side}>
      {ghost}
      <div className={s.heading}>
        <h2>Nodes</h2>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Close nodes"
          onClick={close}
        >
          <X />
        </Button>
      </div>
      <div className={s.search}>
        <Search size={17} />
        <Input
          placeholder="Search nodes"
          aria-label="Search nodes"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {Object.entries(groups).map(([key, title]) => {
        const nodes = matches.filter((node) => node.category === key);
        return (
          nodes.length > 0 && (
            <div className={s.group} key={key}>
              <h3>{title}</h3>
              {nodes.map(({ type, name }) => (
                <button
                  key={type}
                  type="button"
                  className={s.choice}
                  {...handlers(type)}
                  title={`Drag ${name} onto the canvas or click to add`}
                  aria-label={`Add ${name}`}
                >
                  <Glyph kind={type} />
                  <span>{name}</span>
                  <Plus size={16} />
                </button>
              ))}
            </div>
          )
        );
      })}
      {!matches.length && <p className={s.hint}>No matching nodes</p>}
    </section>
  );
}

export function Inspector({
  graph = { nodes: [], edges: [] },
  node,
  version,
  savedCurrent,
  onUseSample,
  selection,
  issues,
  update,
  remove,
  close,
}: {
  graph?: Pick<Draft, "nodes" | "edges">;
  node?: Tile;
  version?: PlaygroundVersion;
  savedCurrent?: boolean;
  onUseSample?: (sample: string) => void;
  selection?: { count: number; connections: number; hasTrigger: boolean };
  issues?: string[];
  update: (data: Tile["data"]) => void;
  remove: () => void;
  close: () => void;
}) {
  const data = node?.data;
  const definition: NodeDefinition | undefined = data && definitions[data.kind];
  return (
    <section aria-label="Inspector" className={s.side}>
      <div className={s.heading}>
        <h2>Inspector</h2>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Close inspector"
          onClick={close}
        >
          <X />
        </Button>
      </div>
      {data && definition ? (
        <div className={s.settings}>
          <div className={s.summary}>
            <Glyph kind={data.kind} />
            <div>
              <h3>{definition.name}</h3>
              <small>{descriptions[data.kind]}</small>
            </div>
          </div>
          {issues && (
            <div className={v.errors} role="status">
              {issues.map((issue) => (
                <p key={issue}>{issue}</p>
              ))}
            </div>
          )}
          <div className={s.field}>
            <Label htmlFor="node-name">Node name</Label>
            <Input
              id="node-name"
              maxLength={120}
              value={data.label}
              onChange={(e) => update({ ...data, label: e.target.value })}
            />
          </div>
          <h4>Configuration</h4>
          {isTrigger(data.kind) && (
            <div className={s.field}>
              <Label htmlFor="trigger-kind">Trigger type</Label>
              <NativeSelect
                id="trigger-kind"
                value={data.kind}
                onChange={(event) => {
                  const kind =
                    event.target.value === "errorTrigger"
                      ? "errorTrigger"
                      : event.target.value === "schedule"
                        ? "schedule"
                        : event.target.value === "webhook"
                          ? "webhook"
                          : "manual";
                  update({
                    kind,
                    label:
                      data.label === definition.name
                        ? definitions[kind].name
                        : data.label,
                    config: { ...definitions[kind].defaults },
                  });
                }}
              >
                <NativeSelectOption value="manual">
                  Manual trigger
                </NativeSelectOption>
                <NativeSelectOption value="errorTrigger">
                  Error Trigger
                </NativeSelectOption>
                <NativeSelectOption value="schedule">
                  Schedule Trigger
                </NativeSelectOption>
                <NativeSelectOption value="webhook">
                  Webhook Trigger
                </NativeSelectOption>
              </NativeSelect>
            </div>
          )}
          {data.kind === "errorTrigger" && (
            <FailureSource
              workflowId={version?.id}
              value={data.config.sourceWorkflowId}
              change={(sourceWorkflowId) =>
                update({ ...data, config: { sourceWorkflowId } })
              }
            />
          )}
          {data.kind === "webhook" && (
            <p className={s.hint}>
              {graph.nodes.some((n) => n.data.kind === "respondToWebhook")
                ? "Live requests wait up to 10 seconds for Respond to Webhook."
                : "Live requests return 202 immediately. Add Respond to Webhook to customize the response."}
            </p>
          )}
          {data.kind === "schedule" && (
            <ScheduleSettings
              config={data.config}
              change={(config) => update({ ...data, config })}
            />
          )}
          {data.kind === "httpRequest" && (
            <HttpSettings
              config={data.config}
              change={(config) => update({ ...data, config })}
            />
          )}
          {node && isTransform(data.kind) && (
            <TransformSettings
              key={node.id}
              kind={data.kind}
              graph={graph}
              node={node}
              change={(config) => update({ ...data, config })}
            />
          )}
          {definition.properties.map(({ key, label, options, multiline }) => {
            if (
              data.kind === "wait" &&
              key !== "mode" &&
              (key === "until") !== (data.config.mode === "until")
            )
              return null;
            if (isTransform(data.kind)) return null;
            if (data.kind === "join" && node)
              return key === "mode" ? (
                <JoinSettings
                  key={node.id}
                  graph={graph}
                  node={node}
                  change={(config) => update({ ...data, config })}
                />
              ) : null;
            if (data.kind === "schedule" || data.kind === "errorTrigger")
              return null;
            if (data.kind === "loopOverItems" && key === "steps" && node)
              return (
                <LoopSettings
                  key={node.id}
                  node={node}
                  graph={graph}
                  change={(steps) =>
                    update({ ...data, config: { ...data.config, steps } })
                  }
                />
              );
            if (data.kind === "aggregate")
              return key === "metrics" && node ? (
                <AggregateSettings
                  key={node.id}
                  node={node}
                  graph={graph}
                  change={(config) => update({ ...data, config })}
                />
              ) : null;
            if (data.kind === "removeDuplicates" && key === "fields" && node)
              return (
                <DuplicatePreview
                  key={node.id}
                  node={node}
                  graph={graph}
                  change={(fields) =>
                    update({ ...data, config: { ...data.config, fields } })
                  }
                />
              );
            if (data.kind === "sort" && key === "rules" && node)
              return (
                <SortRules
                  key={node.id}
                  node={node}
                  graph={graph}
                  change={(rules) =>
                    update({ ...data, config: { ...data.config, rules } })
                  }
                />
              );
            if (data.kind === "filter" && key === "rules" && node)
              return (
                <FilterRules
                  key={node.id}
                  node={node}
                  graph={graph}
                  change={(rules) =>
                    update({ ...data, config: { ...data.config, rules } })
                  }
                />
              );
            if (data.kind === "switch" && key === "rules" && node)
              return (
                <SwitchRules
                  key={`rules:${node.id}`}
                  node={node}
                  graph={graph}
                  change={(rules) =>
                    update({ ...data, config: { ...data.config, rules } })
                  }
                />
              );
            if (
              data.kind === "httpRequest" &&
              (!hasRequestBody(data.config.method) ||
                !["valueMode", "value"].includes(key))
            )
              return null;
            if (data.kind === "webhook" && key === "credentialId")
              return (
                <WebhookCredential
                  key={key}
                  value={data.config.credentialId}
                  change={(credentialId) =>
                    update({
                      ...data,
                      config: { ...data.config, credentialId },
                    })
                  }
                />
              );
            const props = {
              id: `setting-${key}`,
              value: data.config[key] ?? "",
              onChange: (
                e: React.ChangeEvent<
                  HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
                >,
              ) =>
                update({
                  ...data,
                  config: { ...data.config, [key]: e.target.value },
                }),
            };
            return (
              <div key={key} className={s.field}>
                <Label htmlFor={props.id}>{label}</Label>
                {options ? (
                  <NativeSelect {...props} className="w-full">
                    {Object.entries(options).map(([value, text]) => (
                      <NativeSelectOption value={value} key={value}>
                        {text}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                ) : key === "value" &&
                  data.config.valueMode === "expression" &&
                  node ? (
                  <ExpressionField
                    key={node.id}
                    nodeId={node.id}
                    graph={graph}
                    value={props.value}
                    change={(value) =>
                      update({ ...data, config: { ...data.config, value } })
                    }
                  />
                ) : (data.kind === "respondToWebhook" && key === "status") ||
                  (data.kind === "wait" && key === "amount") ||
                  (data.kind === "limit" && key === "count") ||
                  key === "batchSize" ? (
                  <Input {...props} inputMode="numeric" pattern="[0-9]*" />
                ) : multiline ? (
                  <Textarea className="min-h-36 font-mono" {...props} />
                ) : (
                  <Input {...props} />
                )}
              </div>
            );
          })}
          {data.kind === "append" && node && (
            <AppendPreview node={node} graph={graph} />
          )}
          {data.kind === "limit" && node && (
            <LimitPreview node={node} graph={graph} />
          )}
          {data.kind === "splitOut" && node && (
            <SplitOutPreview node={node} graph={graph} />
          )}
          <p className={s.hint}>{definition.hint}</p>
          <ErrorSettings
            kind={data.kind}
            config={data.config}
            change={(config) => update({ ...data, config })}
          />
          {isTrigger(data.kind) && version && (
            <>
              <ErrorTriggerPanel
                version={version}
                saved={!!savedCurrent}
                failure={data.kind === "errorTrigger"}
              />
              <SchedulePanel
                version={version}
                saved={!!savedCurrent}
                schedule={data.kind === "schedule"}
              />
              <WebhookPanel
                key={version.id}
                version={version}
                saved={!!savedCurrent}
                webhook={data.kind === "webhook"}
                onUseSample={onUseSample}
              />
            </>
          )}
          {data.kind === "webhook" && !version && (
            <p className={s.hint}>
              Save this draft to listen for a test event.
            </p>
          )}
          <Button
            variant="ghost"
            className="justify-self-start text-destructive"
            onClick={remove}
          >
            <Trash2 />
            Delete node
          </Button>
        </div>
      ) : selection && selection.count > 1 ? (
        <div className={s.hint}>
          <strong>{selection.count} nodes selected</strong>
          <p>
            {selection.connections} internal{" "}
            {selection.connections === 1 ? "connection" : "connections"}
          </p>
          <p>Drag to move the group. Select one node to edit its settings.</p>
          {selection.hasTrigger && (
            <p>Deselect the trigger to duplicate this group.</p>
          )}
        </div>
      ) : (
        <p className={s.hint}>
          Select a node on the canvas to edit its settings.
        </p>
      )}
    </section>
  );
}
