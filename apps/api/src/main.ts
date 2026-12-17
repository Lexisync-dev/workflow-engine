import { apiConfig } from "@workflow/config";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  const { port, host } = apiConfig();
  await app.listen(port, host);
}

void bootstrap();
