import { Button } from "@workflow/ui";
import { useViewportStore } from "@xyflow/react";
import { Copy, Scan, SlidersHorizontal, Trash2 } from "lucide-react";
import { type CSSProperties, createContext, useContext } from "react";

import s from "./node.module.css";

export type NodeAction = "edit" | "duplicate" | "focus" | "delete";
export const ActionContext = createContext<
  ((id: string, action: NodeAction) => void) | null
>(null);

const actions = [
  ["edit", "Edit", SlidersHorizontal],
  ["duplicate", "Duplicate", Copy],
  ["focus", "Focus", Scan],
  ["delete", "Delete", Trash2],
] as const;

export function NodeActions(props: ActionProps) {
  const zoom = useViewportStore((state) => state.transform[2]);
  return (
    <div
      className={`${s.tools} nodrag nopan`}
      style={{ "--tool-scale": 1 / zoom } as CSSProperties}
    >
      <ActionButtons {...props} />
    </div>
  );
}

type ActionProps = { id: string; label: string; manual: boolean };
export function ActionButtons({ id, label, manual }: ActionProps) {
  const perform = useContext(ActionContext);
  return (
    <div className={s.buttons}>
      {actions.map(([action, title, Icon]) =>
        manual && action === "duplicate" ? null : (
          <Button
            key={action}
            type="button"
            size="icon-sm"
            variant="ghost"
            title={`${title} node`}
            aria-label={`${title} ${label}`}
            data-action={action}
            onKeyDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              if (event.detail > 0) event.currentTarget.blur();
              perform?.(id, action);
            }}
          >
            <Icon />
          </Button>
        ),
      )}
    </div>
  );
}
