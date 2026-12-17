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
RUN bun install --frozen-lockfile
COPY tsconfig.base.json ./
COPY packages packages
COPY scripts/workspaces.mjs scripts/container-files.mjs scripts/

FROM build AS api-build
COPY apps/api apps/api
RUN bun run --cwd apps/api build && bun scripts/container-files.mjs api

FROM build AS worker-build
COPY apps/worker apps/worker
RUN bun run --cwd apps/worker build && bun scripts/container-files.mjs worker

FROM build AS web-build
COPY apps/web apps/web
RUN bun run --cwd apps/web build && bun scripts/container-files.mjs web

FROM workspace AS api-deps
RUN bun install --frozen-lockfile --production --filter @workflow/api

FROM workspace AS worker-deps
RUN bun install --frozen-lockfile --production --filter @workflow/worker

FROM workspace AS web-deps
RUN bun install --frozen-lockfile --production --filter @workflow/web

FROM bun AS server
WORKDIR /app
ENV NODE_ENV=production
COPY tsconfig.base.json ./
USER bun

FROM server AS api
ENV API_HOST=0.0.0.0
COPY --from=api-deps /app/ ./
COPY --from=api-build /runtime/ ./
COPY --from=api-build /app/apps/api/dist apps/api/dist
WORKDIR /app/apps/api
COPY apps/api/tsconfig.json ./
RUN bun -e 'require("reflect-metadata"); require("@workflow/database")'
EXPOSE 3001
CMD ["bun", "dist/main.js"]

FROM server AS worker
COPY --from=worker-deps /app/ ./
COPY --from=worker-build /runtime/ ./
COPY --from=worker-build /app/apps/worker/dist apps/worker/dist
WORKDIR /app/apps/worker
COPY apps/worker/tsconfig.json ./
RUN bun -e 'require("reflect-metadata"); require("@workflow/database")'
CMD ["bun", "dist/main.js"]

FROM docker.io/library/node:24-bookworm-slim AS web
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=web-deps /app/ ./
COPY --from=web-build /runtime/ ./
COPY --from=web-build --chown=node:node /app/apps/web/.next apps/web/.next
WORKDIR /app/apps/web
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0"]
