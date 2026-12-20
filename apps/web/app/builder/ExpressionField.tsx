import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Textarea,
} from "@workflow/ui";
import { Braces, ChevronDown } from "lucide-react";
import { useRef } from "react";
import { insertReference, referenceOptions } from "./expression-editor";
import type { Draft } from "./graph";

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
  const input = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null);
  const options = referenceOptions(nodeId, graph);
  return (
    <>
      <Textarea
        ref={input}
        id="setting-value"
        className="min-h-24 max-h-60 resize-y font-mono text-sm"
        spellCheck={false}
        value={value}
        onChange={(e) => change(e.target.value)}
        placeholder="{{ $json.field }}"
      />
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
            caret.current = null;
          }}
        >
          {options.slice(0, 2).map((option) => entry(option))}
          {options.length > 2 && <DropdownMenuSeparator />}
          {options.slice(2).map((option) => entry(option))}
        </DropdownMenuContent>
      </DropdownMenu>
      <p className="text-xs text-muted-foreground">
        Add a field after <code>$json</code> or <code>.json</code>, like{" "}
        <code>{"{{ $json.total }}"}</code>.
      </p>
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
