import { completeFields, type FieldCompletion } from "@workflow/expressions";
import { ValidationError } from "@workflow/node-definitions";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Textarea,
} from "@workflow/ui";
import { Braces, ChevronDown, ListTree } from "lucide-react";
import {
  lazy,
  Suspense,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import type { Draft } from "../model/graph";
import { useBuilderStore } from "../stores/useBuilderStore";
import { ExpressionPreview } from "./ExpressionPreview";
import {
  applyCompletion,
  insertReference,
  referenceOptions,
} from "./expression-editor";
import s from "./expression-fields.module.css";
import { previewContext, previewSource } from "./expression-preview";
import { FieldMapper } from "./FieldMapper";
import m from "./field-mapper.module.css";
import { createFieldDrag, mapField, mappingSnapshot } from "./field-mapping";
import { MappingTarget } from "./MappingTarget";

const Studio = lazy(() => import("./ExpressionStudio"));
export function ExpressionField({
  nodeId,
  graph,
  value,
  change,
}: {
  nodeId: string;
  graph: Pick<Draft, "nodes" | "edges">;
  value: string;
  change: (value: string) => void;
}) {
  const [studio, expand] = useState(false);
  const destination = useContext(MappingTarget);
  const input = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null);
  const { options, ancestors, upstream } = referenceOptions(nodeId, graph);
  const state = useBuilderStore((s) => s.preview);
  const trigger =
    graph.nodes.find((n) => n.data.kind === "manual")?.data.config.json ?? "{}";
  const data = previewSource(state, trigger);
  const mapped = useMemo(
    () => mappingSnapshot(nodeId, data.source, data.override),
    [nodeId, data.source, data.override],
  );
  const listId = useId();
  const [mapping, setMapping] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [mappingError, setMappingError] = useState("");
  const [dragged] = useState(createFieldDrag);
  const selection = useRef<{
    value: string;
    start: number;
    end: number;
  } | null>(null);
  const finishEdit = useBuilderStore((s) => s.actions.finishEdit);
  const [position, setPosition] = useState<number | null>(null);
  const [index, setIndex] = useState(0);
  const pendingCaret = useRef<number | null>(null);
  const list = useRef<HTMLDivElement>(null);
  function drag(path: string | null, transfer?: DataTransfer) {
    if (path && transfer && mapped) {
      dragged.start(path, mapped, transfer);
      setDragging(true);
    } else {
      dragged.cancel();
      setDragging(false);
    }
  }
  function insertField(path: string) {
    const range = selection.current;
    const next = mapField(
      value,
      path,
      ancestors,
      range?.value === value ? range : undefined,
    );
    if (next.error !== undefined) {
      setMappingError(next.error);
      return;
    }
    setMappingError("");
    finishEdit();
    setPosition(null);
    input.current?.focus();
    if (next.text === value)
      input.current?.setSelectionRange(next.caret, next.caret);
    else {
      pendingCaret.current = next.caret;
      change(next.text);
      finishEdit();
    }
    selection.current = {
      value: next.text,
      start: next.caret,
      end: next.caret,
    };
  }
  function matches() {
    if (position === null) return [];
    try {
      return completeFields(
        value,
        position,
        previewContext(nodeId, data.source, data.override),
        ancestors,
      );
    } catch (error) {
      if (error instanceof SyntaxError || error instanceof ValidationError)
        return [];
      throw error;
    }
  }
  const fields = matches();
  const active = index < fields.length ? index : 0;
  const open = fields.length > 0;
  useLayoutEffect(() => {
    if (pendingCaret.current !== null) {
      input.current?.setSelectionRange(
        pendingCaret.current,
        pendingCaret.current,
      );
      pendingCaret.current = null;
    }
  });
  useLayoutEffect(() => {
    if (open)
      list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);
  function suggest(field: HTMLTextAreaElement) {
    setPosition(
      field.selectionStart === field.selectionEnd ? field.selectionStart : null,
    );
    setIndex(0);
  }
  function accept(item: FieldCompletion) {
    const next = applyCompletion(value, item);
    pendingCaret.current = next.caret;
    setPosition(null);
    change(next.text);
  }
  const mapper = (
    <FieldMapper
      key={`${state.source}:${mapped?.executionId ?? ""}`}
      upstream={upstream}
      snapshot={mapped}
      insert={insertField}
      drag={drag}
    />
  );
  return (
    <>
      {value.includes("{{") && (
        <small className="flex items-center gap-1 text-xs text-muted-foreground">
          <Braces size={13} /> Mapped · live preview below
        </small>
      )}
      <Textarea
        ref={input}
        id="setting-value"
        className={`${m.target} min-h-24 max-h-60 resize-y font-mono text-sm`}
        data-mapping={dragging || undefined}
        onSelect={(e) => {
          const field = e.currentTarget;
          selection.current = {
            value: field.value,
            start: field.selectionStart,
            end: field.selectionEnd,
          };
        }}
        onDragOver={(event) => {
          if (!dragged.accepts(event.dataTransfer)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
        }}
        onDrop={(event) => {
          if (!dragged.accepts(event.dataTransfer)) return;
          event.preventDefault();
          const path = dragged.drop(event.dataTransfer, mapped);
          setDragging(false);
          if (path) insertField(path);
        }}
        spellCheck={false}
        value={value}
        autoComplete="off"
        aria-autocomplete="list"
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-describedby={`${listId}-hint`}
        onBlur={() => setPosition(null)}
        onPointerDown={() => setPosition(null)}
        onChange={(e) => {
          setMappingError("");
          change(e.target.value);
          if (!(e.nativeEvent as InputEvent).isComposing)
            suggest(e.currentTarget);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if ((e.ctrlKey || e.metaKey) && e.code === "Space") {
            e.preventDefault();
            suggest(e.currentTarget);
            return;
          }
          if (!open) return;
          const plain = !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey;
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            setPosition(null);
          } else if (plain && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            setIndex(
              (active + (e.key === "ArrowDown" ? 1 : -1) + fields.length) %
                fields.length,
            );
          } else if (plain && (e.key === "Enter" || e.key === "Tab")) {
            e.preventDefault();
            accept(fields[active]);
          } else if (e.key.length > 1 || e.ctrlKey || e.metaKey)
            setPosition(null);
        }}
        placeholder="{{ $json.field }}"
      />
      {open && (
        <div
          className={s.menu}
          ref={list}
          role="listbox"
          id={listId}
          aria-label="Expression fields"
        >
          {fields.map((item, i) => (
            <div
              key={item.key}
              tabIndex={-1}
              onKeyDown={(event) => {
                if (event.key === "Enter") accept(item);
              }}
              role="option"
              id={`${listId}-${i}`}
              aria-selected={i === active}
              className={s.item}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => accept(item)}
            >
              <span title={item.key}>{item.key}</span>
              <small>{item.type}</small>
            </div>
          ))}
        </div>
      )}
      <small id={`${listId}-hint`} className={s.hint}>
        {open
          ? "↑ ↓ Navigate · Tab to insert · Esc to close"
          : "Type . or press Ctrl+Space for fields"}
      </small>
      <div className={m.actions}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-self-start"
            >
              <Braces />
              Insert reference
              <ChevronDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            className="w-64"
            onCloseAutoFocus={(event) => {
              if (caret.current === null) return;
              event.preventDefault();
              input.current?.focus();
              input.current?.setSelectionRange(caret.current, caret.current);
              setPosition(caret.current);
              setIndex(0);
              caret.current = null;
            }}
          >
            {options.slice(0, 2).map((option) => entry(option))}
            {options.length > 2 && <DropdownMenuSeparator />}
            {options.slice(2).map((option) => entry(option))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => expand(true)}
        >
          Expand editor
        </Button>
        {studio && (
          <Suspense fallback={<span>Opening editor…</span>}>
            <Studio
              initial={value}
              nodeId={nodeId}
              options={options}
              ancestors={ancestors}
              upstream={upstream}
              data={data}
              apply={(text) => {
                finishEdit();
                change(text);
                finishEdit();
              }}
              close={() => expand(false)}
            />
          </Suspense>
        )}
        {!destination && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-expanded={mapping}
            onClick={() => {
              setMapping(!mapping);
              setMappingError("");
            }}
          >
            <ListTree />
            Map fields
          </Button>
        )}
      </div>
      {mappingError && (
        <small role="alert" className="text-destructive">
          {mappingError}
        </small>
      )}
      {destination ? createPortal(mapper, destination) : mapping && mapper}
      <ExpressionPreview
        nodeId={nodeId}
        data={data}
        ancestors={ancestors}
        value={value}
      />
    </>
  );

  function entry(option: (typeof options)[number]) {
    return (
      <DropdownMenuItem
        key={option.value}
        className="flex-col items-start gap-0.5"
        onSelect={() => {
          const field = input.current;
          if (!field) return;
          const next = insertReference(
            value,
            option.value,
            field.selectionStart,
            field.selectionEnd,
          );
          caret.current = next.caret;
          change(next.text);
        }}
      >
        <span className="max-w-full truncate">{option.label}</span>
        <code className="text-xs text-muted-foreground break-all whitespace-normal">
          {option.value}
        </code>
      </DropdownMenuItem>
    );
  }
}
