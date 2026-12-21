// Only this explicit workflow-authored error may cross the executor boundary.
export class WorkflowStop extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message.trim());
    if (
      !/^[A-Z][A-Z0-9_]{0,47}$/.test(code) ||
      !this.message ||
      this.message.length > 500 ||
      /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(this.message)
    )
      throw new TypeError("Invalid workflow error");
  }
}
const local = new Set([
  "set",
  "math",
  "splitOut",
  "filter",
  "sort",
  "limit",
  "removeDuplicates",
  "groupBy",
  "flatten",
  "dateTime",
  "text",
  "aggregate",
  "append",
  "join",
  "merge",
]);
export function supportsPolicy(kind: string) {
  return local.has(kind) || kind === "httpRequest";
}
export function supportsRetry(kind: string) {
  return local.has(kind);
}
export const policyDefaults = {
  onError: "stop",
  retries: "0",
  retryDelay: "1",
  backoff: "fixed",
} as const;
export function readPolicy(kind: string, config: Record<string, unknown>) {
  if (!supportsPolicy(kind)) return;
  const {
    onError = "stop",
    retries = "0",
    retryDelay = "1",
    backoff = "fixed",
  } = config;
  if (
    (onError !== "stop" && onError !== "continue" && onError !== "route") ||
    typeof retries !== "string" ||
    !/^[0-5]$/.test(retries) ||
    (retries !== "0" && !supportsRetry(kind)) ||
    typeof retryDelay !== "string" ||
    !/^([0-9]|[1-9][0-9]{1,3})$/.test(retryDelay) ||
    Number(retryDelay) > 3600 ||
    (backoff !== "fixed" && backoff !== "exponential")
  )
    return;
  return {
    onError,
    retries: Number(retries),
    delayMs: (failedAttempt: number) =>
      1000 *
      Number(retryDelay) *
      (backoff === "fixed" ? 1 : 2 ** (failedAttempt - 1)),
  };
}
