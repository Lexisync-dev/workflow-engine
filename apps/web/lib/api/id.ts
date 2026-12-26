// Server actions receive untrusted arguments. Keep the endpoint and method fixed
// per action, and never interpolate an arbitrary path supplied by the browser.
export function id(value: string) {
  if (
    typeof value !== "string" ||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)
  )
    throw new Error("Invalid workflow identifier.");
  return value;
}
