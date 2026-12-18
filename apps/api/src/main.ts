import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import {
  accessConfig,
  apiConfig,
  executionConfig,
  postgresConfig,
  redisConnection,
} from "@workflow/config";
import { createLogger } from "@workflow/logger";
import { startTelemetry } from "@workflow/observability";
import { AppModule } from "./app.module";
import { configureHttp } from "./http.config";

async function bootstrap() {
  const { host, port } = apiConfig();
  const access = accessConfig();
  postgresConfig();
  if (executionConfig().mode === "queue") redisConnection();
  const shutdown = startTelemetry("workflow-api");
  const app = await NestFactory.create<NestExpressApplication>(
    {
      module: AppModule,
      providers: [
        {
          provide: "TelemetryLifecycle",
          useValue: { onApplicationShutdown: shutdown },
        },
      ],
    },
    {
      bodyParser: false,
      logger: false,
      abortOnError: false,
    },
  );
  try {
    configureHttp(app, access);
    app.enableShutdownHooks();
    await app.listen(port, host);
    createLogger("api").info("api.ready", {
      port,
      mode: executionConfig().mode,
    });
  } catch (error) {
    await app.close();
    throw error;
  }
}
bootstrap().catch(() => {
  createLogger("api").error("api.startup_failed");
  process.exitCode = 1;
});
