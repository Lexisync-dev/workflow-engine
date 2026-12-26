import type { CanvasAnnotation } from "@workflow/contracts";
import { Button, DropdownMenuItem } from "@workflow/ui";
import { useReactFlow, useViewport, ViewportPortal } from "@xyflow/react";
import {
  BoxSelect,
  GripHorizontal,
  Group,
  MoveDiagonal2,
  Palette,
  StickyNote,
  Trash2,
  Ungroup,
} from "lucide-react";
import { type PointerEvent, useContext, useRef } from "react";
import type { Tile } from "../model/graph";
import {
  BuilderStoreContext,
  useBuilderStore,
} from "../stores/useBuilderStore";
import {
  annotationRect,
  canGroup,
  canvasBounds,
  noteSize,
  placeNote,
} from "./annotations";
import s from "./annotations.module.css";

export function useFitCanvas() {
  const flow = useReactFlow();
  const store = useContext(BuilderStoreContext);
  return () => {
    if (!store) return;
    const { nodes, annotations } = store.getState();
    if (!annotations.length) {
      void flow.fitView({ padding: "9%", maxZoom: 1.22 });
      return;
    }
    const bounds = canvasBounds(nodes, annotations);
    if (bounds) void flow.fitBounds(bounds, { padding: "9%" });
  };
}

export function GroupAction({
  menu = false,
  disabled = false,
}: {
  menu?: boolean;
  disabled?: boolean;
}) {
  const nodes = useBuilderStore((s) => s.nodes),
    annotations = useBuilderStore((s) => s.annotations),
    actions = useBuilderStore((s) => s.actions);
  const available = canGroup(nodes, annotations);
  return menu ? (
    <DropdownMenuItem disabled={!available} onSelect={actions.groupSelection}>
      <Group />
      Group nodes
    </DropdownMenuItem>
  ) : (
    <Button
      size="icon-sm"
      variant="ghost"
      disabled={disabled || !available}
      aria-label="Group selected nodes"
      title={
        available
          ? "Group selected nodes"
          : "Select at least two ungrouped nodes"
      }
      onClick={actions.groupSelection}
    >
      <Group />
    </Button>
  );
}

export function AddNote({
  at,
  disabled = false,
}: {
  at?: Tile["position"];
  disabled?: boolean;
}) {
  const flow = useReactFlow();
  const count = useBuilderStore((s) => s.annotations.length);
  const store = useContext(BuilderStoreContext);
  const button = useRef<HTMLButtonElement>(null);
  function create() {
    const rect = button.current
      ?.closest("[data-canvas-host]")
      ?.getBoundingClientRect();
    const point =
      at ??
      (rect &&
        flow.screenToFlowPosition({
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        }));
    if (!point || !store) return;
    const { nodes, annotations, actions } = store.getState();
    const position = at
      ? { x: at.x - noteSize.width / 2, y: at.y - noteSize.height / 2 }
      : placeNote(point, nodes, annotations);
    actions.addNote(position);
    const y = position.y + noteSize.height / 2;
    const zoom = flow.getZoom();
    if (zoom < 0.7 || y !== point.y)
      void flow.setCenter(point.x, y, { zoom: zoom < 0.7 ? 1 : zoom });
  }
  return at ? (
    <DropdownMenuItem disabled={count >= 40} onSelect={create}>
      <StickyNote />
      Add sticky note
    </DropdownMenuItem>
  ) : (
    <Button
      ref={button}
      size="icon-sm"
      variant="ghost"
      disabled={disabled || count >= 40}
      title="Add sticky note"
      aria-label="Add sticky note"
      onClick={create}
    >
      <StickyNote />
    </Button>
  );
}

const colors = ["amber", "mint", "sky", "rose", "violet"] as const;
function Annotation({
  item,
  nodes,
}: {
  item: CanvasAnnotation;
  nodes: Tile[];
}) {
  const { zoom } = useViewport();
  const actions = useBuilderStore((s) => s.actions);
  const drag = useRef<{
    x: number;
    y: number;
    id: number;
    origin: CanvasAnnotation;
  } | null>(null);
  const rect = annotationRect(item, nodes);
  if (!rect) return null;
  const group = item.type === "group";
  const update = actions.updateAnnotation;
  function gesture(resize = false) {
    function finish() {
      drag.current = null;
      actions.finishEdit();
    }
    return {
      onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
        if (e.button !== 0 || !e.isPrimary) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = {
          x: e.clientX,
          y: e.clientY,
          id: e.pointerId,
          origin: item,
        };
        actions.finishEdit();
      },
      onPointerMove: (e: PointerEvent<HTMLButtonElement>) => {
        const last = drag.current;
        if (!last || last.id !== e.pointerId) return;
        const x = (e.clientX - last.x) / zoom,
          y = (e.clientY - last.y) / zoom;
        const origin = last.origin;
        if (origin.type === "group") {
          last.x = e.clientX;
          last.y = e.clientY;
          actions.moveGroup(origin.id, { x, y });
        } else
          update(
            resize
              ? {
                  ...origin,
                  width: Math.max(200, Math.min(900, origin.width + x)),
                  height: Math.max(120, Math.min(800, origin.height + y)),
                }
              : { ...origin, x: origin.x + x, y: origin.y + y },
            `drag:note:${item.id}`,
          );
      },
      onPointerUp: finish,
      onPointerCancel: finish,
      onLostPointerCapture: finish,
    };
  }
  return (
    <section
      className={`${group ? s.group : s.note} nodrag nopan nowheel`}
      data-tone={item.color}
      style={{
        left: rect.x,
        top: rect.y,
        width: rect.width,
        height: rect.height,
      }}
      aria-label={group ? "Node group" : "Sticky note"}
    >
      <div className={s.bar}>
        <button
          type="button"
          className={s.grip}
          aria-label={group ? "Move group" : "Move sticky note"}
          {...gesture()}
        >
          <GripHorizontal size={17} />
        </button>
        {group ? (
          <input
            aria-label="Group name"
            maxLength={80}
            placeholder="Group name"
            value={item.title}
            onBlur={actions.finishEdit}
            onChange={(e) =>
              update({ ...item, title: e.target.value }, `title:${item.id}`)
            }
          />
        ) : (
          <span>Note</span>
        )}
        {group && (
          <button
            type="button"
            aria-label="Select group members"
            title="Select group members"
            onClick={() => actions.selectGroup(item.id)}
          >
            <BoxSelect size={15} />
          </button>
        )}
        <button
          type="button"
          aria-label="Change color"
          title={`Change color · ${item.color}`}
          onClick={() =>
            update({
              ...item,
              color: colors[(colors.indexOf(item.color) + 1) % colors.length],
            })
          }
        >
          <Palette size={15} />
        </button>
        <button
          type="button"
          aria-label={group ? "Ungroup nodes" : "Delete note"}
          title={group ? "Ungroup without deleting nodes" : "Delete note"}
          onClick={() => actions.removeAnnotation(item.id)}
        >
          {group ? <Ungroup size={15} /> : <Trash2 size={15} />}
        </button>
      </div>
      {!group && (
        <>
          <textarea
            aria-label="Sticky note text"
            maxLength={2000}
            placeholder="Write a note…"
            value={item.text}
            onChange={(e) =>
              update({ ...item, text: e.target.value }, `note:${item.id}`)
            }
            onBlur={actions.finishEdit}
          />
          <button
            type="button"
            className={s.resize}
            aria-label="Resize note"
            {...gesture(true)}
          >
            <MoveDiagonal2 size={14} />
          </button>
        </>
      )}
    </section>
  );
}

export function AnnotationsLayer({ hidden }: { hidden?: Set<string> } = {}) {
  const annotations = useBuilderStore((s) => s.annotations);
  const nodes = useBuilderStore((s) => s.nodes);
  return (
    <ViewportPortal>
      {annotations.map((item) =>
        item.type === "group" &&
        item.nodeIds.every((id) => hidden?.has(id)) ? null : (
          <Annotation key={item.id} item={item} nodes={nodes} />
        ),
      )}
    </ViewportPortal>
  );
}
