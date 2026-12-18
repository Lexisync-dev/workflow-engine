export function isLocal() {
  return (
    process.env.WORKFLOW_ENV === "local" ||
    (!process.env.WORKFLOW_ENV && process.env.NODE_ENV !== "production")
  );
}
