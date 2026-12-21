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
import type { ReactNode } from "react";
import { ArrangeItems } from "./AlignmentControls";
import { AddNote, GroupAction, useFitCanvas } from "./AnnotationsLayer";
import { fitOptions } from "./Canvas";
import { insertChoices } from "./edge-insertion";
import { selectedGroup, type Tile } from "./graph";
import { Glyph } from "./NodeGlyph";
import { centeredPosition } from "./palette-drop";
import type { EditorCommand } from "./shortcuts";
import { useBuilderStore } from "./useBuilderStore";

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
        className="w-56"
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
                <DropdownMenuSubContent collisionPadding={8} className="w-44">
                  {Object.values(definitions).map(({ type, name }) => (
                    <DropdownMenuItem
                      key={type}
                      disabled={
                        isTrigger(type) &&
                        nodes.some((n) => isTrigger(n.data.kind))
                      }
                      onSelect={() => add(type, at)}
                    >
                      <Glyph kind={type} />
                      {name}
                    </DropdownMenuItem>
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
            {insertChoices
              .filter((choice) => !target.kind || choice.kind === target.kind)
              .map(({ kind, port, label }) => (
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
              ))}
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
              <DropdownMenuItem onSelect={inspect}>
                <SlidersHorizontal />
                Edit node
              </DropdownMenuItem>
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
                  <DropdownMenuSubContent collisionPadding={8}>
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
