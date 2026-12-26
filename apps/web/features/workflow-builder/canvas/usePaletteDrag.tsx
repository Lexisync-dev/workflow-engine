import type { PlaygroundKind } from "@workflow/contracts";
import { definitions } from "@workflow/node-definitions";
import { toast } from "@workflow/ui";
import {
  type PointerEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import s from "../builder.module.css";
import type { NodeGroup } from "../model/graph";
import { Glyph } from "../nodes/NodeGlyph";
import type { Guide } from "./alignment";
import { type Point, planDrop } from "./palette-drop";

type Plan = ReturnType<typeof planDrop>;
export type PaletteDrag = {
  host: RefObject<HTMLDivElement | null>;
  graph: NodeGroup;
  setDragging: (active: boolean) => void;
  placement: (
    kind: PlaygroundKind,
    point: Point,
    alt: boolean,
  ) => { position: Point; guides: Guide[] };
  setGuides: (guides: Guide[]) => void;
  drop: (
    kind: PlaygroundKind,
    point: Point,
    plan: Exclude<Plan, { type: "blocked" }>,
  ) => void;
};

function locate(host: HTMLDivElement | null, point: Point) {
  if (!host || host.inert) return;
  // Pointer capture keeps the palette button as event.target, even over the canvas.
  const hits = host.ownerDocument
    .elementsFromPoint(point.x, point.y)
    .filter((el) => host.contains(el));
  const hit = hits[0];
  if (
    !hit?.closest(".react-flow") ||
    hit.closest(".react-flow__node, .react-flow__panel") ||
    (hit.closest("button") && !hit.closest(".react-flow__edge"))
  )
    return;
  const group = hit.closest(".react-flow__edge");
  if (!group) return { edge: null };
  // Prefer the visible stroke over overlapping, wider drop zones at low zoom.
  const stroke = hits.find((el) =>
    el.classList.contains("react-flow__edge-path"),
  );
  const target = stroke?.closest(".react-flow__edge") ?? group;
  return { edge: target.querySelector<SVGPathElement>("[data-drop-edge]") };
}

export function usePaletteDrag(
  drag: PaletteDrag,
  add: (kind: PlaygroundKind) => void,
) {
  const start = useRef<(Point & { id: number }) | null>(null);
  const moved = useRef(false);
  const [preview, setPreview] = useState<{
    point: Point;
    kind: PlaygroundKind;
    plan?: Plan;
    edge?: SVGPathElement | null;
  } | null>(null);
  const active = !!preview;
  const edge = preview?.edge;
  const blocked = preview?.plan?.type === "blocked";
  useEffect(() => {
    if (!edge) return;
    edge.dataset.highlight = blocked ? "blocked" : "insert";
    return () => {
      delete edge.dataset.highlight;
    };
  }, [edge, blocked]);
  const { setDragging, setGuides } = drag;
  useEffect(() => {
    if (!active) return;
    function cancel() {
      start.current = null;
      setPreview(null);
      setDragging(false);
    }
    function cancelOnEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        cancel();
      }
    }
    window.addEventListener("keydown", cancelOnEscape, true);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("keydown", cancelOnEscape, true);
      window.removeEventListener("blur", cancel);
      setDragging(false);
      setGuides([]);
    };
  }, [active, setDragging, setGuides]);

  function handlers(kind: PlaygroundKind) {
    function finish(e: PointerEvent<HTMLButtonElement>) {
      if (start.current?.id !== e.pointerId) return;
      start.current = null;
      setPreview(null);
      setDragging(false);
    }
    function resolve(e: PointerEvent<HTMLButtonElement>) {
      const point = { x: e.clientX, y: e.clientY };
      const hit = locate(drag.host.current, point);
      const plan =
        hit && planDrop(drag.graph, kind, hit.edge?.dataset.dropEdge);
      const placement =
        plan?.type === "canvas"
          ? drag.placement(kind, point, e.altKey)
          : undefined;
      return { point, kind, plan, edge: hit?.edge, placement };
    }
    return {
      onPointerDown(e: PointerEvent<HTMLButtonElement>) {
        if (!e.isPrimary || e.button !== 0 || start.current) return;
        moved.current = false;
        start.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
      },
      onPointerMove(e: PointerEvent<HTMLButtonElement>) {
        const origin = start.current;
        if (!origin || origin.id !== e.pointerId) return;
        if (!moved.current) {
          if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) < 6)
            return;
          moved.current = true;
          setDragging(true);
        }
        const next = resolve(e);
        setGuides(next.placement?.guides ?? []);
        setPreview(next);
      },
      onPointerUp(e: PointerEvent<HTMLButtonElement>) {
        if (start.current?.id !== e.pointerId) return;
        finish(e);
        if (!moved.current) return;
        const { point, plan, placement } = resolve(e);
        if (!plan) return;
        if (plan.type === "blocked") toast.error(plan.message);
        else drag.drop(kind, placement?.position ?? point, plan);
      },
      onPointerCancel: finish,
      onLostPointerCapture: finish,
      onClick(e: React.MouseEvent) {
        if (!e.detail || !moved.current) add(kind);
      },
    };
  }
  const plan = preview?.plan;
  const message = !plan
    ? "Drag onto the canvas"
    : plan.type === "blocked"
      ? plan.message
      : plan.type === "choose"
        ? "Choose a branch"
        : plan.type === "insert"
          ? "Insert on connection"
          : "Add to canvas";
  const ghost =
    preview &&
    createPortal(
      <div
        className={s.dragPreview}
        style={{
          left: Math.max(
            6,
            Math.min(window.innerWidth - 218, preview.point.x + 14),
          ),
          top:
            preview.point.y > 76 ? preview.point.y - 70 : preview.point.y + 16,
        }}
        data-blocked={blocked}
        role="status"
      >
        <Glyph kind={preview.kind} />
        <div>
          <strong>{definitions[preview.kind].name}</strong>
          <small>{message}</small>
        </div>
      </div>,
      document.body,
    );
  return { handlers, ghost };
}
