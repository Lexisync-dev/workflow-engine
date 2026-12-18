import type { PlaygroundVersion } from "@workflow/contracts";
import type { WorkflowEntity, WorkflowVersionEntity } from "@workflow/database";
export function mapWorkflowVersion(
  { id, name, revision }: WorkflowEntity,
  version: WorkflowVersionEntity,
): PlaygroundVersion {
  return {
    id,
    name,
    revision,
    versionId: version.id,
    versionNo: version.versionNo,
    published: !!version.publishedAt,
  };
}
