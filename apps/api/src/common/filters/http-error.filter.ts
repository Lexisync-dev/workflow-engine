import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
} from "@nestjs/common";
@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse();
    const status =
      error instanceof HttpException
        ? error.getStatus()
        : error instanceof Error &&
            "type" in error &&
            error.type === "entity.too.large"
          ? 413
          : 500;
    const body =
      error instanceof HttpException ? error.getResponse() : undefined;
    const detail =
      typeof body === "string"
        ? body
        : body && "message" in body
          ? body.message
          : undefined;
    const message =
      status >= 500
        ? status === 503
          ? "Service unavailable."
          : "Internal server error."
        : status === 413
          ? "Request too large."
          : Array.isArray(detail)
            ? detail.join("; ")
            : typeof detail === "string"
              ? detail
              : "Invalid request.";
    response.status(status).json({ statusCode: status, message });
  }
}
