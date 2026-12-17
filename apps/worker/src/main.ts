import "reflect-metadata";
import { bootstrap } from "./bootstrap";

bootstrap().catch(() => {
  console.error(
    "Workflow worker stopped unexpectedly. Check database, Redis and worker configuration.",
  );
  process.exitCode = 1;
});
