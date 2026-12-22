import type { RunChange } from "@workflow/engine";
import type { EntityManager } from "typeorm";

// Called inside the terminal transition transaction. Never copy raw failures or payloads.
export async function enqueueFailureHandler(
  manager: EntityManager,
  change: RunChange,
) {
  const { nodeKey, code } = change.metadata;
  await manager.query(
    `
 INSERT INTO workflow_runs(version_id,error_of,use_run_input,input)
 SELECT h.active_version_id,r.id,true,jsonb_build_object(
 'workflowId',v.workflow_id,'versionId',r.version_id,'runId',r.id,
 'failedAt',r.finished_at,'nodeKey',$2::text,'code',$3::text)
 FROM workflow_runs r
 JOIN workflow_versions v ON v.id=r.version_id
 JOIN workflows src ON src.id=v.workflow_id
 JOIN workflow_error_handlers h ON h.source_workflow_id=src.id
 JOIN workflows dest ON dest.id=h.workflow_id AND dest.workspace_id=src.workspace_id
 WHERE r.id=$1 AND r.status='failed' AND r.error_of IS NULL
 AND src.is_playground AND dest.is_playground AND src.archived_at IS NULL AND dest.archived_at IS NULL
 AND NOT EXISTS (SELECT 1 FROM workflow_nodes n WHERE n.version_id=r.version_id AND n.kind='errorTrigger')
 ON CONFLICT(error_of) DO NOTHING`,
    [
      change.runId,
      typeof nodeKey === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(nodeKey)
        ? nodeKey
        : null,
      typeof code === "string" && /^[A-Z][A-Z0-9_]{0,47}$/.test(code)
        ? code
        : "WORKFLOW_FAILED",
    ],
  );
}
