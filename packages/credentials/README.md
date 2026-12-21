# @workflow/credentials

Server-only vault for API keys, bearer tokens and webhook secrets in the single workspace. Open **Credentials** from home to create, replace or revoke a secret. Names and status are visible to workspace readers. Use non-sensitive names. Replacement advances the revision and keeps the reference stable. Revocation removes the live row's encrypted value and key ID. It cannot invalidate a key at its provider, remove backups or stop an already authorized request.

## Enable storage

The API runs the [migration](../database/src/migrations/1797510000000-credentials.ts) at startup. An empty `WORKFLOW_CREDENTIAL_KEYS` leaves listing and revocation available, disables creation and replacement, and prevents resolution. Invalid non-empty configuration fails initialization. Use fresh independent 32-byte random keys. Keep a protected backup separate from PostgreSQL. Losing the keys makes existing values unrecoverable.

For **first local setup only**, with no populated key setting in the root .env, run this from the repository root. It fills a blank setting or appends one without printing the key. It refuses an existing nonblank setting. Keep the file private and ignored by Git.

```sh
umask 077
bun -e '
import {randomBytes} from "node:crypto";
import {readFileSync,existsSync,writeFileSync} from "node:fs";
const file=".env";
const previous=existsSync(file)?readFileSync(file,"utf8"):"";
const lines=previous.split(/\r?\n/);
const entries=lines.filter(line=>/^\s*(export\s+)?WORKFLOW_CREDENTIAL_KEYS\s*=/.test(line));
if(process.env.WORKFLOW_CREDENTIAL_KEYS || entries.length>1 || (entries.length && entries[0].trim()!=="WORKFLOW_CREDENTIAL_KEYS=")) throw Error("Check existing key configuration");
const value="WORKFLOW_CREDENTIAL_KEYS=v1:"+randomBytes(32).toString("hex");
writeFileSync(file,entries.length?previous.replace(entries[0],value):previous+"\n"+value+"\n");
'
chmod 600 .env
```

Recreate the API and worker with the updated environment after building this revision. Compose passes this setting to those two services. For production inject it through deployment secrets, require authenticated transport, and disable request body capture in proxies and instrumentation. Local access is open. Use synthetic values there.

## Rotate encryption keys

Use comma-separated `id:64-hex-digits` pairs. IDs are unique and contain 1–32 letters, digits, underscores or hyphens. The first key encrypts new writes. Never reuse an ID for different key material.

1. Distribute the new key to readers alongside the old key, then make it first on all writers. Keep both available until rotation completes. Ensure no old writer can create new old-key records.
2. From a trusted checkout configured for the intended, already migrated database and the same keyring, run `bun run --cwd packages/credentials rewrap`. It locks active rows in the local workspace and authenticates every value before the transaction commits. A missing or incorrect key aborts the transaction. Secret revisions are preserved.
3. Run again to confirm zero changes before retiring the old key from services. Retain protected keys needed to restore older backups.

## Inbound webhooks

Create a separate `webhook` credential for each sender with a random 32–4096 character value. [Webhook ingress](../triggers/README.md) checks the presented secret against the active workspace credential. The secret is never returned by the management API. Replacement invalidates the previous value immediately. Revocation rejects future deliveries. Keep inbound secrets separate from outbound HTTP authentication.

## Worker contract

The [contracts](../contracts/src/credentials.ts) reserve a static UUID `credentialId` in node config. [HTTP Request](../nodes/readme.md#http-request) uses a static ID and requires a matching operator-approved endpoint. Future handlers must validate scope, type and status before publication, enforce an approved destination, and independently opt into preview, retry or replay. Never resolve credentials in expression evaluation or temporary previews.

`createCredentialResolver(db)` returns a callback-based operation. The worker supplies its own run ID, lease token and node key, and the handler pins the node and credential kinds. The [query](src/resolver.ts) derives the reference and workspace from the published graph and verifies the running lease at lookup. The callback receives the current value for immediate use. It must never retain it or expose request headers, provider errors or reflected secrets in outputs, logs, traces or history. The resolver discards callback results and replaces failures with a generic error. It cannot police arbitrary callback side effects.

Values use AES-256-GCM with a fresh 12-byte nonce and 16-byte authentication tag. The format version, workspace, ID, kind, revision and key ID are authenticated. See [OWASP storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html). The API and worker share the same keyring and database trust boundary. This provides no isolation against compromise of those processes.
