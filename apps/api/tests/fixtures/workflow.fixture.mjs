export function createWorkflowFixture(json = '{"total":2}') {
  return {
    nodes: [
      { id: "start", kind: "manual", config: { json } },
      { id: "finish", kind: "output", config: {} },
    ],
    edges: [{ source: "start", target: "finish", sourcePort: "out" }],
  };
}
