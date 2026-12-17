# @workflow/logger

Server applications call `configureLogger(service)` once at startup. The observability package does this when tracing starts. Each log is a JSON line on stdout with a UTC timestamp, service, component, level and event. Active spans supply `traceId` and `spanId`.

```ts
import { createLogger } from "@workflow/logger";

const log = createLogger("worker");
log.info("worker.ready", { concurrency: 4 });
```

Set `LOG_LEVEL` to `debug`, `info` (default), `warn` or `error`. Use fixed event names and the operational fields defined in [LogFields](src/index.ts). Never put secrets, raw error messages, query strings or workflow content into event names or allowed fields. The logger drops unknown fields. A failed log sink cannot cause job retries.

Run `bun run --cwd packages/logger test` to check field filtering, severity and sink failure handling.
