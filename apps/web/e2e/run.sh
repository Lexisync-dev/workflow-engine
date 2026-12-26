#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
if [[ -z "${CONTAINER_HOST:-}" && -S "${XDG_RUNTIME_DIR:-}/podman/podman.sock" ]]; then
 export CONTAINER_HOST="unix://$XDG_RUNTIME_DIR/podman/podman.sock"
fi
engine=podman
if [[ "${WORKFLOW_E2E_ENGINE:-}" == docker ]]; then engine=docker;fi
tmp=$(mktemp -d)
pg="" redis=""
pids=()
cleanup(){
 for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
 for id in "$pg" "$redis";do if [[ -n "$id" ]]; then "$engine" stop -t 1 "$id" >/dev/null;fi; done
}
trap cleanup EXIT
export OTEL_EXPORTER_OTLP_ENDPOINT="" WORKFLOW_E2E=1 WORKFLOW_ENV=local API_HOST=127.0.0.1 API_PORT=26301 API_URL=http://127.0.0.1:26301 EXECUTION_MODE=queue
export POSTGRES_USER=workflow POSTGRES_DB=workflow_e2e POSTGRES_HOST=127.0.0.1 REDIS_HOST=127.0.0.1 REDIS_PASSWORD="" WORKFLOW_HTTP_TARGETS="[]" WORKFLOW_CREDENTIAL_KEYS="test:$(openssl rand -hex 32)" NEXT_TELEMETRY_DISABLED=1
export POSTGRES_PASSWORD="$(openssl rand -hex 24)"
if [[ ! -f .next/BUILD_ID ]]; then echo "Build @workflow/web before running browser tests.";exit 1;fi
node -e 'for(const port of [26301,26302])require("node:net").createServer().listen(port,"127.0.0.1",function(){this.close()})'
pg=$("$engine" run --rm -d -e POSTGRES_USER -e POSTGRES_PASSWORD -e POSTGRES_DB -p 127.0.0.1::5432 docker.io/library/postgres:17-alpine)
redis=$("$engine" run --rm -d -p 127.0.0.1::6379 docker.io/library/redis:7-alpine)
POSTGRES_PORT=$("$engine" port "$pg" 5432/tcp |cut -d: -f2)
REDIS_PORT=$("$engine" port "$redis" 6379/tcp |cut -d: -f2)
export POSTGRES_PORT REDIS_PORT
for i in {1..30};do if "$engine" exec "$pg" pg_isready -h 127.0.0.1 -U workflow >/dev/null;then break;fi;sleep 1;done
start(){
 local service=$1
 shift
 "$@" >"$tmp/$service.log" 2>&1 &
 pids+=("$!")
}
echo "Test logs in $tmp"
start api bun --cwd ../api src/main.ts
curl -fs --retry 20 --retry-all-errors --retry-delay 1 "$API_URL/health" -o /dev/null
kill -0 "${pids[0]}"
start scheduler bun --cwd ../api src/scheduler.ts
start worker bun --cwd ../worker src/main.ts
start web node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 26302
curl -fs --retry 40 --retry-all-errors --retry-delay 1 http://127.0.0.1:26302/templates -o /dev/null
kill -0 "${pids[3]}"
node node_modules/@playwright/test/cli.js test "$@"
