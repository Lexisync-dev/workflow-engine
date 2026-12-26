import type { PlaygroundKind } from "@workflow/contracts";
import { definitions, isTrigger } from "@workflow/node-definitions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  toast,
} from "@workflow/ui";
import { useReactFlow } from "@xyflow/react";
import {
  LayoutGrid,
  Maximize,
  Plus,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { selectedGroup, type Tile } from "../model/graph";
import { Glyph } from "../nodes/NodeGlyph";
import { catalog } from "../nodes/node-catalog";
import { useBuilderStore } from "../stores/useBuilderStore";
import type { EditorCommand } from "../toolbar/shortcuts";
import { ArrangeItems } from "./AlignmentControls";
import { AddNote, GroupAction, useFitCanvas } from "./AnnotationsLayer";
import { fitOptions } from "./Canvas";
import style from "./canvas-menu.module.css";
import { insertChoices } from "./edge-insertion";
import { centeredPosition } from "./palette-drop";

export type MenuSubject =
  | { type: "canvas" | "nodes" }
  | { type: "edge"; id: string; kind?: PlaygroundKind };

export type MenuTarget = MenuSubject & { x: number; y: number };

export function CanvasMenu({
  target,
  close,
  command,
  add,
  inspect,
  afterEdit,
}: {
  target: MenuTarget;
  close: () => void;
  command: (id: EditorCommand, at?: Tile["position"]) => ReactNode;
  add: (kind: PlaygroundKind, at: Tile["position"]) => void;
  inspect: () => void;
  afterEdit: (fit: boolean) => void;
}) {
  const state = useBuilderStore((s) => s);
  const { nodes, edges, actions } = state;
  const flow = useReactFlow<Tile>();
  const fitCanvas = useFitCanvas();
  const selection = selectedGroup(state).nodes;
  const position = flow.screenToFlowPosition({ x: target.x, y: target.y });
  const at = centeredPosition(position);
  const full = nodes.length >= 40;
  const edgeFull = full || edges.length >= 80;
  const hasTrigger = nodes.some((n) => isTrigger(n.data.kind));
  const edge =
    target.type === "edge" ? edges.find((e) => e.id === target.id) : undefined;
  function nodeName(id: string) {
    const node = nodes.find((n) => n.id === id);
    return (
      node?.data.label.trim() ||
      (node && definitions[node.data.kind].name) ||
      id
    );
  }
  function insertItem({ kind, port, label }: (typeof insertChoices)[number]) {
    if (target.type !== "edge") return null;
    return (
      <DropdownMenuItem
        key={kind + port}
        disabled={edgeFull}
        onSelect={() => {
          if (!actions.insertOnEdge(target.id, kind, port)) {
            toast.error(
              "Could not split this connection. Check the graph structure.",
            );
            return;
          }
          afterEdit(true);
          inspect();
        }}
      >
        <Glyph kind={kind} />
        {label}
      </DropdownMenuItem>
    );
  }
  return (
    <DropdownMenu
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
      modal={false}
    >
      {/* Anchor the shared keyboard-accessible menu to the pointer or edge button. */}
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden="true"
          style={{
            position: "fixed",
            left: target.x,
            top: target.y,
            width: 0,
            height: 0,
            pointerEvents: "none",
          }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        aria-label="Workflow actions"
        align="start"
        sideOffset={1}
        collisionPadding={8}
        className={style.menu}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        {target.type === "canvas" ? (
          <>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger disabled={full}>
                <Plus />
                Add node
              </DropdownMenuSubTrigger>
              <DropdownMenuPortal>
                <DropdownMenuSubContent
                  collisionPadding={8}
                  className={style.menu}
                >
                  {catalog.map(({ title, kinds }) => (
                    <Fragment key={title}>
                      <DropdownMenuLabel>{title}</DropdownMenuLabel>
                      {kinds.map((type) => (
                        <DropdownMenuItem
                          key={type}
                          disabled={isTrigger(type) && hasTrigger}
                          onSelect={() => add(type, at)}
                        >
                          <Glyph kind={type} />
                          {definitions[type].name}
                        </DropdownMenuItem>
                      ))}
                    </Fragment>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuPortal>
            </DropdownMenuSub>
            <AddNote at={position} />
            {command("paste", at)}
            <DropdownMenuSeparator />
            {command("undo")}
            {command("redo")}
            <DropdownMenuSeparator />
            {command("autoLayout")}
            {command("selectAll")}
            <DropdownMenuItem onSelect={fitCanvas}>
              <Maximize />
              Fit workflow
            </DropdownMenuItem>
          </>
        ) : target.type === "edge" ? (
          <>
            <DropdownMenuLabel>
              {edgeFull
                ? full
                  ? "40 node limit reached"
                  : "80 connection limit reached"
                : target.kind
                  ? "Continue on branch"
                  : "Insert node"}
            </DropdownMenuLabel>
            {edge && (
              <p
                className={style.route}
                title={`${nodeName(edge.source)} → ${nodeName(edge.target)}`}
              >
                {nodeName(edge.source)} → {nodeName(edge.target)}
              </p>
            )}
            {target.kind
              ? insertChoices
                  .filter((choice) => choice.kind === target.kind)
                  .map(insertItem)
              : catalog.map(({ title, kinds }) => {
                  const choices = insertChoices.filter((choice) =>
                    kinds.includes(choice.kind),
                  );
                  if (!choices.length) return null;
                  return (
                    <DropdownMenuSub key={title}>
                      <DropdownMenuSubTrigger disabled={edgeFull}>
                        <Glyph kind={choices[0].kind} />
                        {title}
                      </DropdownMenuSubTrigger>
                      <DropdownMenuPortal>
                        <DropdownMenuSubContent
                          collisionPadding={8}
                          className={style.menu}
                        >
                          {choices.map(insertItem)}
                        </DropdownMenuSubContent>
                      </DropdownMenuPortal>
                    </DropdownMenuSub>
                  );
                })}
            {!target.kind && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => {
                    actions.deleteEdge(target.id);
                    afterEdit(false);
                  }}
                >
                  <Trash2 />
                  Delete connection
                </DropdownMenuItem>
              </>
            )}
          </>
        ) : (
          <>
            {selection.length === 1 ? (
              <>
                <DropdownMenuLabel className={style.subject}>
                  <Glyph kind={selection[0].data.kind} />
                  <span>{nodeName(selection[0].id)}</span>
                </DropdownMenuLabel>
                <DropdownMenuItem onSelect={inspect}>
                  <SlidersHorizontal />
                  Edit node
                </DropdownMenuItem>
              </>
            ) : (
              <DropdownMenuLabel>
                {selection.length} nodes selected
              </DropdownMenuLabel>
            )}
            <DropdownMenuItem
              onSelect={() =>
                void flow.fitView({ ...fitOptions, nodes: selection })
              }
            >
              <Maximize />
              Focus selection
            </DropdownMenuItem>
            {selection.length > 1 && <GroupAction menu />}
            {selection.length > 1 && (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <LayoutGrid />
                  Arrange
                </DropdownMenuSubTrigger>
                <DropdownMenuPortal>
                  <DropdownMenuSubContent
                    className={style.menu}
                    collisionPadding={8}
                  >
                    <ArrangeItems count={selection.length} />
                  </DropdownMenuSubContent>
                </DropdownMenuPortal>
              </DropdownMenuSub>
            )}
            <DropdownMenuSeparator />
            {command("copy")}
            {command("cut")}
            {command("duplicate")}
            <DropdownMenuSeparator />
            {command("delete")}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
