import { autocompletion, completionKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import {
  Decoration,
  EditorView,
  keymap,
  lineNumbers,
  MatchDecorator,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import {
  completeFields,
  functions,
  validateExpression,
} from "@workflow/expressions";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@workflow/ui";
import { useEffect, useRef, useState } from "react";
import type { referenceOptions } from "./expression-editor";
import {
  type PreviewData,
  type PreviewSnapshot,
  previewContext,
  previewExpression,
} from "./expression-preview";
import { FieldMapper } from "./FieldMapper";
import { createFieldDrag } from "./field-mapping";

const tokens = new MatchDecorator({
  regexp:
    /\{\{|\}\}|\$(?:json|node|execution)\b|\b(?:upper|lower|trim|length)(?=\()|["'][^"']*["']/g,
  decoration: (m) =>
    Decoration.mark({
      class: m[0].startsWith("$")
        ? "text-sky-600 dark:text-sky-300 font-bold"
        : "text-violet-600 dark:text-violet-300",
    }),
});
const highlight = ViewPlugin.fromClass(
  class {
    decorations;
    constructor(view: EditorView) {
      this.decorations = tokens.createDeco(view);
    }
    update(update: ViewUpdate) {
      this.decorations = tokens.updateDeco(update, this.decorations);
    }
  },
  { decorations: (p) => p.decorations },
);
type Props = ReturnType<typeof referenceOptions> & {
  nodeId: string;
  data: PreviewData;
  mapped?: PreviewSnapshot;
  initial: string;
  close: () => void;
  apply: (text: string) => void;
};
export default function ExpressionStudio({
  initial,
  mapped,
  nodeId,
  data,
  ancestors,
  options,
  upstream,
  apply,
  close,
}: Props) {
  const [text, set] = useState(initial);
  const editor = useRef<EditorView | null>(null);
  const [host, mount] = useState<HTMLDivElement | null>(null);
  const [dragged] = useState(createFieldDrag);
  const [context] = useState(() => ({
    data,
    ancestors,
    options,
    nodeId,
    mapped,
  }));
  useEffect(() => {
    if (!host) return;
    const view = new EditorView({
      parent: host,
      doc: initial,
      extensions: [
        history(),
        lineNumbers(),
        EditorView.lineWrapping,
        EditorView.domEventHandlers({
          dragover(e) {
            if (!e.dataTransfer || !dragged.accepts(e.dataTransfer))
              return false;
            e.preventDefault();
            return true;
          },
          drop(e, v) {
            if (!e.dataTransfer) return false;
            const path = dragged.drop(e.dataTransfer, context.mapped);
            if (!path) return false;
            e.preventDefault();
            const pos =
              v.posAtCoords({ x: e.clientX, y: e.clientY }) ??
              v.state.selection.main.head;
            v.dispatch({ changes: { from: pos, insert: `{{ ${path} }}` } });
            return true;
          },
        }),
        highlight,
        EditorView.contentAttributes.of({ "aria-label": "Expression code" }),
        EditorView.theme({
          "&": {
            minHeight: "12rem",
            background: "var(--card)",
            color: "var(--foreground)",
          },
          ".cm-gutters, .cm-tooltip": {
            background: "var(--muted)",
            color: "var(--foreground)",
          },
          ".cm-content": { caretColor: "var(--foreground)" },
        }),
        autocompletion({
          override: [
            (ctx) => {
              const source = ctx.state.doc.toString();
              try {
                const fields = completeFields(
                  source,
                  ctx.pos,
                  previewContext(
                    context.nodeId,
                    context.data.source,
                    context.data.override,
                  ),
                  context.ancestors,
                );
                if (fields.length)
                  return {
                    from: fields[0].start,
                    to: fields[0].end,
                    filter: false,
                    options: fields.map((f) => ({
                      label: f.key,
                      detail: f.type,
                      apply: f.insert + (f.close ? " }}" : ""),
                    })),
                  };
              } catch {}
              const word = ctx.matchBefore(/[a-zA-Z$]+/);
              if (!word && !ctx.explicit) return null;
              const from = word?.from ?? ctx.pos;
              const inside =
                source.lastIndexOf("{{", from) > source.lastIndexOf("}}", from);
              return {
                from,
                options: [
                  ...Object.entries(functions).map(([label, detail]) => ({
                    label,
                    detail,
                    apply: inside ? `${label}($json)` : `{{ ${label}($json) }}`,
                  })),
                  ...context.options.map((o) => ({
                    label: o.value.slice(3, -3),
                    detail: o.label,
                    apply: inside ? o.value.slice(3, -3) : o.value,
                  })),
                ],
              };
            },
          ],
        }),
        keymap.of([...completionKeymap, ...defaultKeymap, ...historyKeymap]),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) set(u.state.doc.toString());
        }),
      ],
    });
    editor.current = view;
    view.focus();
    return () => view.destroy();
  }, [host, initial, context, dragged]);
  function insert(value: string) {
    const view = editor.current;
    if (view) {
      view.dispatch(view.state.replaceSelection(value));
      view.focus();
    }
  }
  let invalid = "";
  try {
    validateExpression(text, ancestors);
  } catch (e) {
    invalid = e instanceof Error ? e.message : "Invalid expression";
  }
  const result = previewExpression(
    text,
    nodeId,
    ancestors,
    data.source,
    data.override,
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-4xl">
        <DialogTitle>Edit expression</DialogTitle>
        <DialogDescription>
          Ctrl + Space for suggestions. Apply updates the node. Escape discards
          these edits.
        </DialogDescription>
        <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
          <section className="min-w-0 space-y-3">
            <div
              ref={mount}
              className="max-h-72 overflow-auto rounded-lg border font-mono text-sm"
            />
            <span className="text-xs text-muted-foreground">
              {text.length} / 4096
            </span>
            <h3 className="text-sm font-medium">Preview</h3>
            <pre
              aria-live="polite"
              className="max-h-48 overflow-auto rounded-lg bg-muted p-3 text-sm"
            >
              {invalid || result.error || result.text}
            </pre>
          </section>
          <aside className="min-w-0 space-y-2 text-sm">
            <h3>Functions · one reference</h3>
            {Object.entries(functions).map(([name, detail]) => (
              <button
                type="button"
                className="block w-full rounded p-1 text-left hover:bg-muted"
                key={name}
                onClick={() => insert(`{{ ${name}($json) }}`)}
              >
                <code>{name}()</code>
                <small className="block text-muted-foreground">{detail}</small>
              </button>
            ))}
            <FieldMapper
              snapshot={mapped}
              upstream={upstream}
              insert={(path) => insert(`{{ ${path} }}`)}
              drag={(path, transfer) => {
                if (path && transfer && mapped)
                  dragged.start(path, mapped, transfer);
                else dragged.cancel();
              }}
            />
          </aside>
        </div>
        <Button
          disabled={!!invalid}
          onClick={() => {
            apply(text);
            close();
          }}
        >
          Apply expression
        </Button>
      </DialogContent>
    </Dialog>
  );
}
