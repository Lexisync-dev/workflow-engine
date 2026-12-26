import type { PlaygroundVersion } from "@workflow/contracts";
import {
  definitions,
  isTransform,
  isTrigger,
  type NodeDefinition,
} from "@workflow/node-definitions";
import { Button, Label, NativeSelect, NativeSelectOption } from "@workflow/ui";
import {
  CircleAlert,
  Info,
  Layers,
  Maximize2,
  MousePointer2,
  Pencil,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import s from "../builder.module.css";
import { ErrorSettings } from "../integrations/ErrorSettings";
import {
  ErrorTriggerPanel,
  FailureSource,
} from "../integrations/ErrorTriggerPanel";
import { HttpSettings } from "../integrations/HttpSettings";
import { SchedulePanel, ScheduleSettings } from "../integrations/SchedulePanel";
import { WebhookPanel } from "../integrations/WebhookPanel";
import type { Draft, Tile } from "../model/graph";
import { Glyph } from "../nodes/NodeGlyph";
import { descriptions } from "../nodes/node-descriptions";
import v from "../validation/validation.module.css";
import { AggregateSettings } from "./AggregateSettings";
import { AppendPreview } from "./AppendPreview";
import { DuplicatePreview } from "./DuplicatePreview";
import { FilterRules } from "./FilterRules";
import { InspectorSection } from "./InspectorSection";
import styles from "./inspector.module.css";
import { JoinSettings } from "./JoinSettings";
import { LimitPreview } from "./LimitPreview";
import { LoopSettings } from "./LoopSettings";
import { PropertyField } from "./PropertyField";
import { SortRules } from "./SortRules";
import { SplitOutPreview } from "./SplitOutPreview";
import { SwitchRules } from "./SwitchRules";
import { TransformSettings } from "./TransformSettings";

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
  expand,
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
  expand?: () => void;
  close: () => void;
}) {
  const data = node?.data;
  const definition: NodeDefinition | undefined = data && definitions[data.kind];
  return (
    <section aria-label="Inspector" className={styles.inspector}>
      <div className={styles.header}>
        {data && definition ? (
          <>
            <Glyph kind={data.kind} />
            <div className={styles.identity}>
              <label className={styles.name}>
                <span className="sr-only">Node name</span>
                <input
                  id="node-name"
                  maxLength={120}
                  placeholder={definition.name}
                  value={data.label}
                  onChange={(e) => update({ ...data, label: e.target.value })}
                />
                <Pencil size={12} />
              </label>
              <h2>
                {!data.label || data.label === definition.name
                  ? descriptions[data.kind]
                  : definition.name}
              </h2>
            </div>
          </>
        ) : (
          <h2>Inspector</h2>
        )}
        {expand && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Expand node editor"
            title="Expand node editor"
            onClick={expand}
          >
            <Maximize2 />
          </Button>
        )}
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
        <div className={styles.body} key={node?.id}>
          {!!issues?.length && (
            <div className={v.errors} role="status">
              {issues.map((issue) => (
                <p className={styles.issue} key={issue}>
                  <CircleAlert size={14} />
                  {issue}
                </p>
              ))}
            </div>
          )}
          <InspectorSection
            icon={SlidersHorizontal}
            title="Configuration"
            expanded
          >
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
            {definition.properties.map((property) => {
              const { key, collection } = property;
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
              if (collection === "steps" && node)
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
                return collection === "metrics" && node ? (
                  <AggregateSettings
                    key={node.id}
                    node={node}
                    graph={graph}
                    change={(config) => update({ ...data, config })}
                  />
                ) : null;
              if (collection === "duplicates" && node)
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
              if (collection === "sort" && node)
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
              if (collection === "filter" && node)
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
              if (collection === "switch" && node)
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
              if (data.kind === "httpRequest" && !property.when) return null;
              return (
                <PropertyField
                  key={key}
                  property={property}
                  graph={graph}
                  nodeId={node?.id}
                  config={data.config}
                  change={(value) =>
                    update({
                      ...data,
                      config: { ...data.config, [key]: value },
                    })
                  }
                />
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
            <p className={styles.help}>
              <Info size={14} />
              {definition.hint}
            </p>
          </InspectorSection>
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
            size="sm"
            className={styles.remove}
            onClick={remove}
          >
            <Trash2 />
            Delete node
          </Button>
        </div>
      ) : selection && selection.count > 1 ? (
        <div className={styles.empty}>
          <Layers size={22} />
          <h3>{selection.count} nodes selected</h3>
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
        <div className={styles.empty}>
          <MousePointer2 size={22} />
          <h3>No node selected</h3>
          <p>Select a node on the canvas to edit its settings.</p>
        </div>
      )}
    </section>
  );
}
