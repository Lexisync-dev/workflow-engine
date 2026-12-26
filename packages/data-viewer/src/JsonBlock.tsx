import { Button, toast } from "@workflow/ui";
import { Copy } from "lucide-react";
import s from "./json-block.module.css";

export function JsonBlock({ value, label }: { value: unknown; label: string }) {
  const text = JSON.stringify(value, null, 2);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("JSON copied");
    } catch {
      toast.error(
        "Clipboard unavailable. Select the JSON to copy it manually.",
      );
    }
  }
  return (
    <div data-json-block="" className={s.json}>
      <pre>{text}</pre>
      <Button
        variant="ghost"
        size="icon-sm"
        title="Copy JSON"
        aria-label={`Copy ${label} JSON`}
        onClick={copy}
      >
        <Copy />
      </Button>
    </div>
  );
}
