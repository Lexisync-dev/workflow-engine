import type { CredentialKind } from "@workflow/contracts";
import type { CredentialEntity } from "@workflow/database";
import type { DataSource } from "typeorm";
import { Keyring } from "./keyring";

interface LeasedNode {
  runId: string;
  workerToken: string;
  nodeKey: string;
  // Both kinds are constants provided by the trusted handler.
  nodeKind: string;
  credentialKind: Exclude<CredentialKind, "webhook">;
  credentialId?: string;
}

export function createCredentialResolver(
  db: DataSource,
  config = process.env.WORKFLOW_CREDENTIAL_KEYS,
) {
  const keys = config ? new Keyring(config) : null;
  return async function withNodeCredential(
    node: LeasedNode,
    consume: (secret: string) => Promise<void>,
  ): Promise<void> {
    try {
      if (!keys) throw new Error();
      const [row] = await db.query<CredentialEntity[]>(
        `
 SELECT c.id,c.workspace_id AS "workspaceId",c.kind,c.revision,c.key_id AS "keyId",c.ciphertext
 FROM workflow_runs r
 JOIN workflow_versions v ON v.id=r.version_id AND v.published
 JOIN workflows w ON w.id=v.workflow_id
 JOIN workflow_nodes n ON n.version_id=v.id AND n.node_key=$3 AND n.kind=$4
 JOIN credentials c ON c.workspace_id=w.workspace_id AND c.id::text=n.config->>'credentialId'
 WHERE r.id=$1 AND r.worker_token=$2 AND r.status='running' AND r.lease_until>clock_timestamp()
 AND c.kind=$5 AND c.revoked_at IS NULL AND ($6::uuid IS NULL OR c.id=$6)
 `,
        [
          node.runId,
          node.workerToken,
          node.nodeKey,
          node.nodeKind,
          node.credentialKind,
          node.credentialId ?? null,
        ],
      );
      if (!row) throw new Error();
      await consume(keys.open(row));
    } catch {
      // Driver exceptions and provider errors can contain sensitive request data.
      throw new Error("Credential operation failed");
    }
  };
}
