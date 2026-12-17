import { Handle, type NodeProps, Position } from "@xyflow/react";
import {
  AlignLeft,
  Files,
  Languages,
  ListFilter,
  Pencil,
  ScanText,
  Sparkles,
  Tags,
} from "lucide-react";
import type { Step } from "../utils/graph";

export const templates = [
  {
    name: "Custom prompt",
    icon: Sparkles,
    tone: "purple",
    hint: "Write instructions",
    text: "",
  },
  {
    name: "Summarize",
    icon: AlignLeft,
    tone: "blue",
    hint: "Condense long content",
    text: "Summarize the article in one paragraph. Keep the main point and key evidence.",
  },
  {
    name: "Extract",
    icon: ScanText,
    tone: "teal",
    hint: "Pull out key information",
    text: "Extract the three most important insights from the summary as a bulleted list.",
  },
  {
    name: "Rewrite",
    icon: Files,
    tone: "purple",
    hint: "Change the tone or style",
    text: "Rewrite the insights as a short LinkedIn post with an engaging opening line.",
  },
  {
    name: "Classify",
    icon: Tags,
    tone: "orange",
    hint: "Assign labels or categories",
    text: "Classify the text by topic and return the most relevant label.",
  },
  {
    name: "Translate",
    icon: Languages,
    tone: "pink",
    hint: "Change the language",
    text: "Translate the text into English while preserving the original tone.",
  },
  {
    name: "Filter",
    icon: ListFilter,
    tone: "blue",
    hint: "Keep relevant results",
    text: "Filter the list to keep only actionable items.",
  },
];

export function templateFor(prompt: string) {
  return (
    templates.find(
      (t) => t.text && prompt.toLowerCase().startsWith(t.name.toLowerCase()),
    ) ?? templates[0]
  );
}

export function PromptNode({ data, selected }: NodeProps<Step>) {
  const { name, icon: Icon, tone } = templateFor(data.prompt);
  return (
    <div className={`card ${selected ? "chosen" : ""}`}>
      <div className="row">
        <span className={`symbol ${tone}`}>
          <Icon />
        </span>
        <strong>{name}</strong>
        <Pencil className="muted" size={15} />
      </div>
      <p>{data.prompt || "Click to write a prompt…"}</p>
      <div className="ports">
        <span>Input</span>
        <span>Output</span>
      </div>
      <Handle
        type="target"
        position={data.vertical ? Position.Top : Position.Left}
        aria-label="Input"
      />
      <Handle
        type="source"
        position={data.vertical ? Position.Bottom : Position.Right}
        aria-label="Output"
      />
    </div>
  );
}
