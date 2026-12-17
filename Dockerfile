FROM docker.io/oven/bun:1.4.2 AS bun
FROM docker.io/library/node:24-bookworm-slim AS workspace
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json bun.lock ./
COPY apps/worker/package.json apps/worker/
COPY tests/integration/package.json tests/integration/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/types/package.json packages/types/
COPY packages/database/package.json packages/database/
COPY packages/node-definitions/package.json packages/node-definitions/
COPY packages/nodes/package.json packages/nodes/
COPY packages/queue/package.json packages/queue/
COPY packages/contracts/package.json packages/contracts/
COPY packages/engine/package.json packages/engine/
COPY packages/fsm/package.json packages/fsm/
COPY packages/graph/package.json packages/graph/

FROM workspace AS build
RUN bun install --frozen-lockfile
COPY tsconfig.base.json ./
COPY packages/types/src packages/types/src
COPY packages/database/src packages/database/src
COPY packages/node-definitions/src packages/node-definitions/src
COPY packages/nodes/src packages/nodes/src
COPY packages/queue/src packages/queue/src
COPY packages/contracts packages/contracts
COPY packages/graph/src packages/graph/src

FROM build AS api-build
COPY packages/engine/src packages/engine/src
COPY packages/fsm/src packages/fsm/src
COPY apps/api apps/api
RUN cd apps/api && bun run build

FROM build AS worker-build
COPY packages/engine/src packages/engine/src
COPY packages/fsm/src packages/fsm/src
COPY apps/worker apps/worker
RUN cd apps/worker && bun run build

FROM workspace AS worker-deps
RUN bun install --frozen-lockfile --production --filter @workflow/worker

FROM bun AS worker
WORKDIR /app
ENV NODE_ENV=production
COPY --from=worker-deps /app/ ./
COPY --from=worker-build /app/packages/contracts/src packages/contracts/src
COPY --from=worker-build /app/packages/types/src packages/types/src
COPY --from=worker-build /app/packages/database/src packages/database/src
COPY --from=worker-build /app/packages/node-definitions/src packages/node-definitions/src
COPY --from=worker-build /app/packages/nodes/src packages/nodes/src
COPY --from=worker-build /app/packages/queue/src packages/queue/src
COPY --from=worker-build /app/packages/engine/src packages/engine/src
COPY --from=worker-build /app/packages/fsm/src packages/fsm/src
COPY --from=worker-build /app/packages/graph/src packages/graph/src
COPY --from=worker-build /app/apps/worker/dist apps/worker/dist
USER bun
WORKDIR /app/apps/worker
CMD ["bun", "dist/main.js"]

FROM build AS web-build
COPY apps/web apps/web
RUN cd apps/web && bun run build

FROM workspace AS api-deps
RUN bun install --frozen-lockfile --production --filter @workflow/api

FROM bun AS api
WORKDIR /app
ENV NODE_ENV=production API_HOST=0.0.0.0
COPY --from=api-deps /app/ ./
COPY --from=api-build /app/packages/contracts/src packages/contracts/src
COPY --from=api-build /app/packages/types/src packages/types/src
COPY --from=api-build /app/packages/database/src packages/database/src
COPY --from=api-build /app/packages/node-definitions/src packages/node-definitions/src
COPY --from=api-build /app/packages/nodes/src packages/nodes/src
COPY --from=api-build /app/packages/queue/src packages/queue/src
COPY --from=api-build /app/packages/engine/src packages/engine/src
COPY --from=api-build /app/packages/fsm/src packages/fsm/src
COPY --from=api-build /app/packages/graph/src packages/graph/src
COPY --from=api-build /app/apps/api/dist apps/api/dist
USER bun
WORKDIR /app/apps/api
EXPOSE 3001
CMD ["bun", "dist/main.js"]

FROM workspace AS web-deps
RUN bun install --frozen-lockfile --production --filter @workflow/web

FROM docker.io/library/node:24-bookworm-slim AS web
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=web-deps /app/ ./
COPY --from=web-build /app/packages/node-definitions/src packages/node-definitions/src
COPY --from=web-build /app/packages/contracts/src packages/contracts/src
COPY --from=web-build /app/packages/graph/src packages/graph/src
COPY --from=web-build --chown=node:node /app/apps/web/.next apps/web/.next
WORKDIR /app/apps/web
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0"]
