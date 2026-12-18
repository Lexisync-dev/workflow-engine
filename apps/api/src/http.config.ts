import { ValidationPipe } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { accessConfig } from "@workflow/config";
import { HttpErrorFilter } from "./common/filters/http-error.filter";
import { AccessGuard } from "./common/guards/access.guard";
import { traceRequest } from "./common/middleware/request-tracing.middleware";
export function configureHttp(
  app: NestExpressApplication,
  access = accessConfig(),
) {
  app.use(traceRequest);
  app.useBodyParser("json", { limit: "256kb" });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      validationError: { target: false, value: false },
    }),
  );
  app.useGlobalGuards(new AccessGuard(access));
  app.useGlobalFilters(new HttpErrorFilter());
  if (!access.production) {
    const config = new DocumentBuilder()
      .setTitle("Workflow API")
      .setDescription(
        "Manage workflow graphs, published versions and execution history. Use bearer tokens in production.",
      )
      .setVersion("1")
      .addBearerAuth()
      .addSecurityRequirements("bearer")
      .build();
    SwaggerModule.setup(
      "docs",
      app,
      SwaggerModule.createDocument(app, config),
      { jsonDocumentUrl: "/docs/openapi.json" },
    );
  }
}
