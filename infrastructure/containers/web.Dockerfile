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

FROM build AS web-build
COPY apps/web apps/web
RUN bun run --cwd apps/web build && bun scripts/container-files.mjs web

FROM workspace AS web-deps
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile --production --filter @workflow/web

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
