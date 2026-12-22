import { definitions } from "@workflow/node-definitions";
import { Button, Popover, PopoverContent, PopoverTrigger } from "@workflow/ui";
import { useConnection } from "@xyflow/react";
import { Cable, ChevronRight, CircleCheck, TriangleAlert } from "lucide-react";
import { useState } from "react";
import type { Tile } from "./graph";
import { type CanvasValidation, handleIssue } from "./validation";
import s from "./validation.module.css";

export function GraphValidation({
  validation,
  nodes,
  focus,
}: {
  validation: CanvasValidation;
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
  const count = issues.length;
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
            <h3>Workflow issues</h3>
            <p>
              {canSave
                ? "You can save a draft. Fix these issues before testing or publishing."
                : "Fix the graph structure before saving."}
            </p>
            <div className={s.list}>
              {issues.map(({ nodeId, message, edgeIndex }) => {
                const node = nodes.find((n) => n.id === nodeId);
                return (
                  <button
                    type="button"
                    key={JSON.stringify([nodeId, message, edgeIndex])}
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
                      {message}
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
