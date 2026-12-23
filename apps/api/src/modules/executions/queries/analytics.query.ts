import { BadRequestException } from "@nestjs/common";
import type { RunAnalytics } from "@workflow/contracts";
import { localPlayground } from "@workflow/database";
import type { DataSource } from "typeorm";
export async function analytics(
  db: DataSource,
  from: string,
  until: string,
): Promise<RunAnalytics> {
  const start = Date.parse(from),
    end = Date.parse(until);
  if (!(start < end && end - start <= 93 * 86400000))
    throw new BadRequestException("Choose a range of 1 to 93 days.");
  const [row] = await db.query<RunAnalytics[]>(
    `
 WITH scoped AS (
 SELECT r.id,w.id AS workflow,w.name,r.queued_at,r.finished_at,r.status
 FROM workflow_runs r JOIN workflow_versions v ON v.id=r.version_id JOIN workflows w ON w.id=v.workflow_id
 WHERE w.is_playground AND w.archived_at IS NULL AND w.workspace_id=$1 AND r.queued_at >= $2 AND r.queued_at < $3
 ), days AS (
 SELECT to_char(queued_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS day,count(*) total,
 count(*) FILTER(WHERE status='succeeded') succeeded,count(*) FILTER(WHERE status='failed') failed,
 count(*) FILTER(WHERE status='cancelled') cancelled, round(avg(extract(epoch FROM finished_at-queued_at)*1000)) duration
 FROM scoped GROUP BY 1
 ), popular AS (
 SELECT workflow id,name,count(*) total,count(*) FILTER(WHERE status='failed') failed FROM scoped GROUP BY workflow,name ORDER BY total DESC,workflow LIMIT 10
 ), timings AS (
 SELECT n.kind,round(avg(extract(epoch FROM a.finished_at-a.started_at)*1000)) duration,count(*) attempts,count(*) FILTER(WHERE a.status='failed') failed
 FROM scoped s JOIN node_attempts a ON a.run_id=s.id JOIN workflow_nodes n ON n.version_id=a.version_id AND n.node_key=a.node_key WHERE a.finished_at IS NOT NULL GROUP BY n.kind
 )
 SELECT coalesce((SELECT json_agg(days ORDER BY day) FROM days),'[]') days,
 coalesce((SELECT json_agg(popular ORDER BY total DESC,id) FROM popular),'[]') workflows,
 coalesce((SELECT json_agg(timings ORDER BY duration DESC,kind) FROM timings),'[]') nodes
 `,
    [localPlayground.workspaceId, new Date(start), new Date(end)],
  );
  return row;
}
