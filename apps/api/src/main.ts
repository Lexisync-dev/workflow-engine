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
import { AppModule } from "./app.module";
import { configureHttp } from "./http";

async function bootstrap() {
  const { host, port } = apiConfig();
  const access = accessConfig();
  postgresConfig();
  if (executionConfig().mode === "queue") redisConnection();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  configureHttp(app, access);
  app.enableShutdownHooks();
  await app.listen(port, host);
}
void bootstrap();
