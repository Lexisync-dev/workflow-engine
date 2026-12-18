import { type NextRequest, NextResponse } from "next/server";
import { authorization } from "./lib/api/authorization";
import { isLocal } from "./lib/environment";
export async function proxy(request: NextRequest) {
  if (isLocal()) return NextResponse.next();
  const token = authorization(request.headers.get("authorization"));
  if (token) {
    const result = await fetch(
      new URL("/api/v1/nodes", process.env.API_URL ?? "http://127.0.0.1:3001"),
      {
        headers: { Authorization: token },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      },
    ).catch(() => null);
    if (result?.ok) return NextResponse.next();
    if (result?.status !== 401)
      return new NextResponse("Service unavailable", { status: 503 });
  }
  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Workflow", charset="UTF-8"' },
  });
}
export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.svg|favicon.ico).*)"],
};
