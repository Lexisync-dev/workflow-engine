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

FROM build AS api-build
COPY apps/api apps/api
RUN bun run --cwd apps/api build && bun scripts/container-files.mjs api

FROM workspace AS api-deps
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile --production --filter @workflow/api

FROM bun AS server
WORKDIR /app
ENV NODE_ENV=production
COPY tooling/typescript tooling/typescript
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
