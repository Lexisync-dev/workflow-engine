#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
cd tests/integration
exec bun test migrations.test.ts
