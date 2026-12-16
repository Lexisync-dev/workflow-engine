#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
exec bun run test --filter=@workflow/api
