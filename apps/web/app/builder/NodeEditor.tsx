import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@workflow/ui";
import { Pin, PinOff } from "lucide-react";
import { type ReactNode, useState } from "react";
import { DataViewer } from "./DataViewer";
import { PreviewSourceSelect } from "./ExpressionPreview";
import { togglePin } from "./expression-preview";
import type { Tile } from "./graph";
import { MappingTarget } from "./MappingTarget";
import { NodeInput } from "./NodeInput";
import s from "./node-editor.module.css";
import { useBuilderStore } from "./useBuilderStore";

export function NodeEditor({
  node,
  children,
  compact,
  close,
}: {
  node: Tile;
  children: ReactNode;
  compact: boolean;
  close: () => void;
}) {
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const [tab, setTab] = useState("Parameters");
  const preview = useBuilderStore((s) => s.preview);
  const snapshot =
    preview.source === "sample" ? undefined : preview[preview.source];

  const output = snapshot?.ports?.get(node.id);
  const setPreview = useBuilderStore((s) => s.actions.setPreview);
  const pinned = preview.pinned?.ports?.has(node.id);
  const panes = [
    {
      title: "Input",
      content: (
        <>
          {!compact && <div ref={setTarget} />}
          <NodeInput id={node.id} />
        </>
      ),
    },
    {
      title: "Parameters",
      content: (
        <MappingTarget.Provider value={compact ? null : target}>
          {children}
        </MappingTarget.Provider>
      ),
    },
    {
      title: "Output",
      content: (
        <>
          {(pinned || output) && (
            <Button
              variant="outline"
              size="sm"
              title="Pinned data stays in this tab and is never published"
              onClick={() => setPreview(togglePin(preview, node.id))}
            >
              {pinned ? <PinOff /> : <Pin />}
              {pinned ? "Unpin output" : "Pin output"}
            </Button>
          )}
          {output === undefined ? (
            "Test the workflow or choose Use for previews in History."
          ) : (
            <>
              <p>{snapshot?.label} · Recorded output</p>
              {Object.entries(output).map(([port, value]) => (
                <DataViewer key={port} value={value} label={port} />
              ))}
              {!Object.keys(output).length && <p>No ports emitted data.</p>}
            </>
          )}
        </>
      ),
    },
  ];
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent showCloseButton={false} className={s.editor}>
        <div className={s.bar}>
          <DialogTitle className="truncate text-sm">Node editor</DialogTitle>
          <DialogDescription className="sr-only">
            Changes apply directly to the workflow draft.
          </DialogDescription>
          <PreviewSourceSelect />
          <Button size="sm" onClick={close}>
            Done
          </Button>
        </div>
        {compact ? (
          <Tabs value={tab} onValueChange={setTab} className={s.mobile}>
            <TabsList aria-label="Node editor views">
              {panes.map((p) => (
                <TabsTrigger value={p.title} key={p.title}>
                  {p.title}
                </TabsTrigger>
              ))}
            </TabsList>
            {panes.map((p) => (
              <div
                hidden={tab !== p.title}
                key={p.title}
                className={p.title === "Parameters" ? s.parameters : s.data}
              >
                {p.content}
              </div>
            ))}
          </Tabs>
        ) : (
          <ResizablePanelGroup orientation="horizontal" id="node-editor">
            {panes.flatMap(({ title, content }, i) => [
              i > 0 ? (
                <ResizableHandle
                  withHandle
                  key={`${title}-handle`}
                  aria-label={`Resize ${title}`}
                />
              ) : null,
              <ResizablePanel
                key={title}
                id={title}
                defaultSize={i === 1 ? "38%" : "31%"}
                minSize={i === 1 ? 285 : 195}
              >
                <section aria-label={title} className={s.pane}>
                  <h3>{title}</h3>
                  <div className={i === 1 ? s.parameters : s.data}>
                    {content}
                  </div>
                </section>
              </ResizablePanel>,
            ])}
          </ResizablePanelGroup>
        )}
      </DialogContent>
    </Dialog>
  );
}
