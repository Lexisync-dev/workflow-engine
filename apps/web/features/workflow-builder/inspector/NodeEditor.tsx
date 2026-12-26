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
import { DataViewer } from "../data-viewer/DataViewer";
import { PreviewSourceSelect } from "../expressions/ExpressionPreview";
import { togglePin } from "../expressions/expression-preview";
import { MappingTarget } from "../expressions/MappingTarget";
import type { Tile } from "../model/graph";
import { useBuilderStore } from "../stores/useBuilderStore";
import { Fixtures } from "./Fixtures";
import { NodeInput, useNodeInput } from "./NodeInput";
import { NodeTest, useNodeTest } from "./NodeTest";
import s from "./node-editor.module.css";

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
  const input = useNodeInput(node);
  const [isolated, setIsolated] = useState(false);
  const manual = useBuilderStore((s) =>
    s.nodes.some((n) => n.data.kind === "manual"),
  );
  const pin =
    preview.source === "pinned" && input.value !== undefined
      ? input.selected?.id
      : undefined;
  const canRunPath =
    !!pin ||
    (manual &&
      !input.selected &&
      !preview.overrideInput &&
      (preview.source === "sample" || preview.source === "path"));
  const through = canRunPath && !isolated;
  const test = useNodeTest(
    node,
    input.value,
    through,
    input.data.sample,
    () => setTab("Output"),
    pin,
  );
  const snapshot = test.snapshot ?? input.snapshot;

  const output = snapshot?.ports?.get(node.id);
  const setPreview = useBuilderStore((s) => s.actions.setPreview);
  const pinned = preview.pinned?.ports?.has(node.id);
  const panes = [
    {
      title: "Input",
      content: (
        <>
          {!compact && <div ref={setTarget} />}
          {canRunPath && (
            <label className="mb-3 flex items-center gap-2">
              <input
                type="checkbox"
                checked={isolated}
                disabled={test.pending}
                onChange={(e) => setIsolated(e.target.checked)}
              />
              Test only this node with the displayed input
            </label>
          )}
          {through && (
            <p className="mb-2">
              {pin
                ? "Test from the pinned output through this node. Earlier steps are skipped."
                : "Test through node runs previous steps from the manual trigger sample."}
            </p>
          )}
          <NodeInput input={input} />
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
          {(!compact || test.reason) && <NodeTest test={test} />}
          {test.pending ? (
            <p role="status">Testing…</p>
          ) : test.error ? (
            <p role="alert">{test.error}</p>
          ) : (
            <>
              {test.data && (
                <p role="status">
                  {test.through ? "Path test" : "Isolated test"} ·{" "}
                  {test.data.status} · {test.data.durationMs} ms
                </p>
              )}
              {test.data?.errorMessage && (
                <p role="alert">{test.data.errorMessage}</p>
              )}
              <Fixtures
                key={node.id}
                node={node}
                input={input.value}
                output={output}
              />
              {(pinned || output) && (
                <Button
                  variant="outline"
                  size="sm"
                  title="Pinned data stays in this tab and is never published"
                  onClick={() =>
                    setPreview(togglePin(preview, node.id, snapshot))
                  }
                >
                  {pinned ? <PinOff /> : <Pin />}
                  {pinned ? "Unpin output" : "Pin output"}
                </Button>
              )}
              {output === undefined ? (
                test.data ? (
                  test.data.status === "succeeded" ? (
                    <p>This node was skipped. Check the upstream branch.</p>
                  ) : null
                ) : (
                  <p>
                    Test the workflow or choose Use for previews in History.
                  </p>
                )
              ) : (
                <>
                  {!test.data && <p>{snapshot?.label} · Recorded output</p>}
                  {Object.entries(output).map(([port, value]) => (
                    <DataViewer
                      compare={input.value}
                      key={port}
                      value={value}
                      label={port}
                    />
                  ))}
                  {!Object.keys(output).length && <p>No ports emitted data.</p>}
                </>
              )}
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
            {!test.reason && (
              <div className="self-center">
                <NodeTest test={test} />
              </div>
            )}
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
