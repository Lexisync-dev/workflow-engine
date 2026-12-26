import type { PlaygroundDraft, PlaygroundVersion } from "@workflow/contracts";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@workflow/ui";
import { versionHistory, versionSnapshot } from "../../../lib/api/actions";
import { useApiQuery } from "../../../lib/query/useApi";
import { Changes } from "../../versions/Changes";

export function PublishReview({
  version,
  warnings = [],
  draft,
  close,
  publish,
}: {
  version: PlaygroundVersion;
  warnings?: import("../validation/diagnostics").Warning[];
  draft: PlaygroundDraft;
  close: () => void;
  publish: () => void;
}) {
  const history = useApiQuery(
    ["publish-review", version.id, version.revision],
    () => versionHistory(version.id),
    { gcTime: 0 },
  );
  const previous = history.data?.versions.find((v) => v.publishedAt);
  const base = useApiQuery(
    ["publish-base", version.id, previous?.id],
    () => versionSnapshot(version.id, previous?.id ?? ""),
    { enabled: !!previous, gcTime: 0 },
  );
  const stale =
    history.data && history.data.current.revision !== version.revision;
  const ready = history.isSuccess && !stale && (!previous || base.isSuccess);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent>
        <DialogTitle>Publish version {version.versionNo}?</DialogTitle>
        <DialogDescription>
          Publishing locks this version of {draft.name}. Further edits will
          start a new draft.
        </DialogDescription>
        <div className="max-h-32 overflow-auto rounded border p-3 text-sm">
          Graph checks passed · {warnings.length} warnings
          {warnings.map((w) => (
            <p key={w.nodeId + w.message}>
              {w.nodeId} · {w.message}
            </p>
          ))}
        </div>
        {stale ? (
          <p role="alert">
            This workflow changed. Reopen it to review the latest version.
          </p>
        ) : history.error || base.error ? (
          <p role="alert">
            Could not load the previous version. Close and try again.
          </p>
        ) : !ready ? (
          <p role="status">Checking versions…</p>
        ) : previous && base.data ? (
          <div>
            <h3 className="text-sm font-medium">
              Changes since v{previous.versionNo}
            </h3>
            <Changes before={base.data} after={draft} />
          </div>
        ) : (
          <p>
            First publication with {draft.nodes.length} nodes and{" "}
            {draft.edges.length} connections.
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button disabled={!ready} onClick={publish}>
            Publish version {version.versionNo}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
