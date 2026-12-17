FROM docker.io/oven/bun:1.4.2 AS bun
FROM docker.io/library/node:24-bookworm-slim AS base
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json bun.lock ./

FROM base AS manifests
COPY apps apps
COPY packages packages
COPY tests tests
COPY scripts/workspaces.mjs scripts/container-files.mjs scripts/
RUN bun scripts/container-files.mjs manifests

FROM base AS workspace
COPY --from=manifests /manifests/ ./

FROM workspace AS build
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile
COPY tooling/typescript tooling/typescript
COPY packages packages
COPY scripts/workspaces.mjs scripts/container-files.mjs scripts/

FROM build AS worker-build
COPY apps/worker apps/worker
RUN bun run --cwd apps/worker build && bun scripts/container-files.mjs worker

FROM workspace AS worker-deps
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile --production --filter @workflow/worker

FROM bun AS server
WORKDIR /app
ENV NODE_ENV=production
COPY tooling/typescript tooling/typescript
USER bun

FROM server AS worker
COPY --from=worker-deps /app/ ./
COPY --from=worker-build /runtime/ ./
COPY --from=worker-build /app/apps/worker/dist apps/worker/dist
WORKDIR /app/apps/worker
COPY apps/worker/tsconfig.json ./
RUN bun -e 'require("reflect-metadata"); require("@workflow/database")'
CMD ["bun", "dist/main.js"]
