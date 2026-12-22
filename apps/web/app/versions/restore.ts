import type {
  PlaygroundDraft,
  PlaygroundVersion,
  SavedPlayground,
} from "@workflow/contracts";

export function restoreDraft(
  current: PlaygroundVersion,
  source: SavedPlayground,
): PlaygroundDraft {
  if (
    current.id !== source.id ||
    current.revision !== source.revision ||
    !source.published
  )
    throw Error("Refresh version history before restoring.");
  return {
    name: current.name,
    nodes: source.nodes,
    edges: source.edges,
    annotations: source.annotations ?? [],
  };
}
