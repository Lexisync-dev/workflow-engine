import { definitions } from "@workflow/node-definitions";
import { Button, Popover, PopoverContent, PopoverTrigger } from "@workflow/ui";
import { useConnection } from "@xyflow/react";
import { Cable, ChevronRight, CircleCheck, TriangleAlert } from "lucide-react";
import { useState } from "react";
import type { Tile } from "../model/graph";
import { type CanvasValidation, handleIssue } from "./validation";
import s from "./validation.module.css";

export function GraphValidation({
  validation,
  warnings = [],
  nodes,
  focus,
}: {
  validation: CanvasValidation;
  warnings?: import("./diagnostics").Warning[];
  nodes: Tile[];
  focus: (node: Tile) => void;
}) {
  const [open, setOpen] = useState(false);
  const { issues, canSave, graph } = validation;
  const feedback = useConnection((c) => {
    if (!c.inProgress) return null;
    if (!c.toHandle)
      return c.fromHandle.type === "source"
        ? "Drag to an input"
        : "Drag to an output";
    return handleIssue(graph, c.fromHandle, c.toHandle) ?? "Release to connect";
  });
  const verdict = useConnection((c) =>
    !c.inProgress || !c.toHandle ? "pending" : c.isValid ? "valid" : "invalid",
  );
  const count = issues.length + warnings.length;
  const groups = new Map<string, { message: string; warning: boolean }[]>();
  for (const item of [
    ...issues.map((i) => ({
      ...i,
      warning: false,
      nodeId:
        i.nodeId ??
        (i.edgeIndex === undefined
          ? undefined
          : graph.edges[i.edgeIndex]?.target),
    })),
    ...warnings.map((w) => ({ ...w, warning: true })),
  ]) {
    const id = item.nodeId ?? "";
    const list = groups.get(id) ?? [];
    if (
      !list.some(
        (i) => i.message === item.message && i.warning === item.warning,
      )
    )
      list.push(item);
    groups.set(id, list);
  }
  if (feedback)
    return (
      <div className={s.feedback} role="status" data-validity={verdict}>
        {verdict === "pending" ? (
          <Cable size={15} />
        ) : verdict === "valid" ? (
          <CircleCheck size={15} />
        ) : (
          <TriangleAlert size={15} />
        )}
        {feedback}
      </div>
    );
  return (
    <div className={s.validation}>
      {count === 0 ? (
        <span className={s.ready} role="status">
          <CircleCheck size={15} /> Valid graph
        </span>
      ) : (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              size="sm"
              variant="outline"
              className={s.trigger}
              aria-label={`Review ${count} workflow ${count === 1 ? "issue" : "issues"}`}
            >
              <TriangleAlert />
              <span aria-live="polite">
                {count} {count === 1 ? "issue" : "issues"}
              </span>
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            side="top"
            collisionPadding={12}
            className={s.panel}
            aria-label="Workflow validation"
          >
            <h3>
              Problems · {issues.length} errors · {warnings.length} warnings
            </h3>
            <p>
              {!issues.length
                ? "Review warnings before publishing."
                : canSave
                  ? "You can save a draft. Fix these issues before testing or publishing."
                  : "Fix the graph structure before saving."}
            </p>
            <div className={s.list}>
              {[...groups].map(([nodeId, items]) => {
                const node = nodes.find((n) => n.id === nodeId);
                return (
                  <button
                    type="button"
                    key={nodeId}
                    disabled={!node}
                    onClick={() => {
                      if (node) {
                        setOpen(false);
                        focus(node);
                      }
                    }}
                  >
                    <span>
                      <strong>
                        {node
                          ? node.data.label.trim() ||
                            definitions[node.data.kind].name
                          : "Workflow"}
                      </strong>
                      {items.map(({ message, warning }) => (
                        <span
                          key={`${warning}:${message}`}
                          className={
                            warning
                              ? "block text-muted-foreground"
                              : "block text-destructive"
                          }
                        >
                          {warning ? "Warning" : "Error"} · {message}
                        </span>
                      ))}
                    </span>
                    {node && <ChevronRight size={16} />}
                  </button>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
