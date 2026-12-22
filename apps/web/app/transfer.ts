import {
  CreateWorkflowSchema,
  type PlaygroundDraft,
} from "@workflow/contracts";
import { fromDraft, restore, toDraft } from "./builder/graph";
export function portable({ name, nodes, edges, annotations }: PlaygroundDraft) {
  return {
    format: "workflow/v1",
    draft: {
      name,
      edges,
      annotations,
      nodes: nodes.map((n) => {
        const config = { ...n.config };
        if (config.credentialId) config.credentialId = "@choose";
        if (config.sourceWorkflowId) config.sourceWorkflowId = "";
        return { ...n, config };
      }),
    },
  };
}
export function parseTransfer(text: string) {
  const file = JSON.parse(text);
  if (file?.format !== "workflow/v1")
    throw Error("Unsupported workflow format");
  const draft = CreateWorkflowSchema.parse(file.draft) as PlaygroundDraft;
  const slots: string[] = [];
  for (const n of draft.nodes) {
    if (n.config.credentialId) {
      if (
        n.config.credentialId !== "@choose" ||
        !["httpRequest", "webhook"].includes(n.kind)
      )
        throw Error("Unexpected credential");
      slots.push(n.id);
      n.config.credentialId = "";
    }
    if (n.config.sourceWorkflowId) throw Error("Unexpected workflow link");
  }
  return { draft: toDraft(restore(JSON.stringify(fromDraft(draft)))), slots };
}
export function remap(
  { draft, slots }: ReturnType<typeof parseTransfer>,
  choices: Map<string, string>,
) {
  return {
    ...draft,
    nodes: draft.nodes.map((n) => {
      if (!slots.includes(n.id)) return n;
      const credentialId = choices.get(n.id);
      if (!credentialId) throw Error("Choose each credential first");
      return { ...n, config: { ...n.config, credentialId } };
    }),
  };
}
