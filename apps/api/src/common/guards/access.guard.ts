import { timingSafeEqual } from "node:crypto";
import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from "@nestjs/common";
import type { accessConfig } from "@workflow/config";

function matches(value: string, token?: string) {
  if (!token) return false;
  const actual = Buffer.from(value),
    expected = Buffer.from(token);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export const WEBHOOK_INGRESS = Symbol("webhook-ingress");
export class AccessGuard implements CanActivate {
  constructor(private readonly access: ReturnType<typeof accessConfig>) {}
  canActivate(context: ExecutionContext) {
    if (Reflect.getMetadata(WEBHOOK_INGRESS, context.getHandler()) === true)
      return true;
    const request = context.switchToHttp().getRequest();
    if (
      !this.access.production ||
      (request.path === "/health" && request.method === "GET")
    )
      return true;
    const match = /^Bearer ([!-~]+)$/i.exec(
      request.headers.authorization ?? "",
    );
    if (!match) throw new UnauthorizedException();
    if (matches(match[1], this.access.write)) return true;
    if (!matches(match[1], this.access.read)) throw new UnauthorizedException();
    if (!["GET", "HEAD"].includes(request.method))
      throw new ForbiddenException();
    return true;
  }
}
