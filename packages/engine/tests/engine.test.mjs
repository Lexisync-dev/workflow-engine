import { expect, test } from "bun:test";
import {
  GraphError,
  InvalidPlan,
  WorkflowEngine,
  WorkflowRuntime,
} from "../src/index";

const edge = (targetKey, sourcePort = "out", targetPort = "in") => ({
  targetKey,
  sourcePort,
  targetPort,
});
const node = (nodeKey, outgoing = [], config = {}) => ({
  nodeKey,
  kind: nodeKey,
  config,
  outgoing,
});
async function collect(engine, input = null) {
  const events = [];
  for await (const event of engine.execute("run", input)) events.push(event);
  return events;
}

test("invalid plans fail before any handler starts", () => {
  const handlers = { a: () => ({}) };
  expect(() => new WorkflowEngine([], handlers)).toThrow(InvalidPlan);
  expect(() => new WorkflowEngine([node("a"), node("a")], handlers)).toThrow(
    GraphError,
  );
  expect(() => new WorkflowEngine([node("a", [edge("a")])], handlers)).toThrow(
    GraphError,
  );
  expect(() => new WorkflowEngine([node("a", [edge("b")])], handlers)).toThrow(
    GraphError,
  );
  expect(() => new WorkflowEngine([node("a"), node("b")], handlers)).toThrow(
    InvalidPlan,
  );
});

test("joins collect active inputs and skipped branches produce no events", async () => {
  const engine = new WorkflowEngine(
    [
      node("start", [
        edge("left", "yes"),
        edge("right", "yes"),
        edge("skip", "no"),
      ]),
      node("skip", [edge("join")]),
      node("left", [edge("join", "out", "a")]),
      node("right", [edge("join", "out", "b")]),
      node("join"),
    ],
    {
      start: ({ input }) => ({ yes: input }),
      skip: () => {
        throw new Error("inactive");
      },
      left: ({ inputs }) => ({ out: inputs[0].value }),
      right: async () => ({ out: false }),
      join: ({ inputs }) => ({ out: inputs }),
    },
  );
  const events = await collect(engine, 0);
  expect(events.map((e) => e.nodeKey)).toEqual([
    "start",
    "start",
    "left",
    "left",
    "right",
    "right",
    "join",
    "join",
  ]);
  expect(events.at(-1).runOutput).toEqual({
    join: {
      out: [
        { port: "a", source: "left", value: 0 },
        { port: "b", source: "right", value: false },
      ],
    },
  });
});

test("runs isolate config, incoming data and emitted outputs", async () => {
  const nodes = [
    node("read", [edge("write")], { count: 1 }),
    node("write"),
    node("other"),
  ];
  const engine = new WorkflowEngine(nodes, {
    read: ({ config, input }) => ({ out: { count: config.count++, input } }),
    write: ({ inputs }) => ({ out: inputs[0].value }),
    other: () => ({ out: null }),
  });
  nodes[0].config.count = 9;
  for (const input of [2, 3]) {
    let result;
    for await (const event of engine.execute("run", input)) {
      if (event.status === "succeeded" && event.nodeKey === "read")
        event.output.out.count = 20;
      if (event.runOutput) result = event.runOutput;
    }
    expect(result).toEqual({
      write: { out: { count: 1, input } },
      other: { out: null },
    });
  }
});

test("a caller can stop at the running event before invoking a handler", async () => {
  let called = false;
  const engine = new WorkflowEngine([node("a")], {
    a: () => {
      called = true;
      return {};
    },
  });
  for await (const event of engine.execute("cancel")) {
    expect(event).toEqual({ nodeKey: "a", status: "running" });
    break;
  }
  expect(called).toBe(false);
});

test("handler errors and invalid output stop execution without exposing private data", async () => {
  for (const a of [
    () => {
      throw new Error("secret");
    },
    () => ({ out: NaN }),
    () => ({ out: "\u0000" }),
    () => ({ out: undefined }),
  ]) {
    const engine = new WorkflowEngine([node("a", [edge("b")]), node("b")], {
      a,
      b: () => ({}),
    });
    expect(await collect(engine)).toEqual([
      { nodeKey: "a", status: "running" },
      { nodeKey: "a", status: "failed" },
    ]);
  }
});

test("standalone retries isolate inputs and return the terminal run", async () => {
  const engine = new WorkflowEngine(
    [node("first", [edge("last")]), node("last")],
    {
      first: ({ input }) => ({ out: input }),
      last: ({ inputs, attempt }) => {
        if (attempt === 1) {
          inputs[0].value.count = 99;
          throw new Error("temporary failure");
        }
        return { out: inputs[0].value };
      },
    },
  );
  const stream = engine.execute("example", { count: 1 }, { maxAttempts: 2 });
  const states = [];
  let next = await stream.next();
  while (!next.done) {
    states.push([next.value.nodeKey, next.value.status]);
    next = await stream.next();
  }
  expect(states).toEqual([
    ["first", "running"],
    ["first", "succeeded"],
    ["last", "running"],
    ["last", "failed"],
    ["last", "running"],
    ["last", "succeeded"],
  ]);
  expect(next.value).toMatchObject({
    status: "succeeded",
    output: { last: { out: { count: 1 } } },
  });
  expect(next.value.finishedAt.getTime()).toBeGreaterThanOrEqual(
    next.value.startedAt.getTime(),
  );
});

test("runtime rejects invalid retry settings before touching persistence", async () => {
  const runtime = new WorkflowRuntime({
    withRun: () => {
      throw new Error("unexpected transaction");
    },
  });
  for (const maxAttempts of [0, 1.5, Infinity]) {
    await expect(runtime.execute("id", {}, { maxAttempts })).rejects.toThrow(
      RangeError,
    );
  }
});

test("runtime drives lifecycle and hands the final attempt and run to the same transaction", async () => {
  const writes = [];
  let run;
  let inTransaction = false;
  const store = {
    async create(initial) {
      run = { ...initial, id: "r" };
      return run;
    },
    async withRun(id, work) {
      expect(id).toBe("r");
      const batch = [];
      inTransaction = true;
      try {
        const result = await work({
          run,
          nodes: async () => [node("a")],
          saveRun: async (change) => {
            batch.push([change.fromStatus, change.event, change.toStatus]);
          },
          saveAttempt: async (a) => {
            batch.push([a.nodeKey, a.attempt, a.status]);
          },
        });
        writes.push(batch);
        return result;
      } finally {
        inTransaction = false;
      }
    },
  };
  const runtime = new WorkflowRuntime(store);
  const queued = await runtime.enqueue("v");
  expect(queued.status).toBe("queued");
  const completed = await runtime.execute(queued.id, {
    a: () => ({ out: inTransaction }),
  });
  expect(completed.output).toEqual({ a: { out: false } });
  expect(writes).toEqual([
    [["queued", "start", "running"]],
    [["a", 1, "running"]],
    [
      ["a", 1, "succeeded"],
      ["running", "succeed", "succeeded"],
    ],
  ]);
});

test("parallel execution fills freed slots without waiting for unrelated roots", async () => {
  const slow = Promise.withResolvers();
  const fast = Promise.withResolvers();
  const started = Promise.withResolvers();
  const calls = [];
  let active = 0;
  let peak = 0;
  const run = async ({ nodeKey }) => {
    calls.push(nodeKey);
    peak = Math.max(peak, ++active);
    if (nodeKey === "slow") await slow.promise;
    if (nodeKey === "fast") {
      started.resolve();
      await fast.promise;
    }
    if (nodeKey === "child") slow.resolve();
    active--;
    return { out: nodeKey };
  };
  const engine = new WorkflowEngine(
    [node("slow"), node("fast", [edge("child")]), node("third"), node("child")],
    { slow: run, fast: run, third: run, child: run },
  );
  const events = Array.fromAsync(
    engine.execute("r", null, { maxConcurrency: 2 }),
  );
  await started.promise;
  expect(calls).toEqual(["slow", "fast"]);
  fast.resolve();
  const history = await events;
  expect(peak).toBe(2);
  expect(calls).toEqual(["slow", "fast", "third", "child"]);
  expect(history.filter((e) => e.runOutput)).toHaveLength(1);
  expect(history.at(-1).runOutput).toEqual({
    slow: { out: "slow" },
    third: { out: "third" },
    child: { out: "child" },
  });
});

test("joins wait through retries and skipped chains and preserve port order", async () => {
  const gate = Promise.withResolvers();
  const engine = new WorkflowEngine(
    [
      node("start", [edge("a"), edge("b"), edge("skip", "missing")]),
      node("a", [edge("join", "x"), edge("join", "y")]),
      node("b", [edge("join")]),
      node("skip", [edge("alsoSkipped")]),
      node("alsoSkipped", [edge("join")]),
      node("join"),
    ],
    {
      start: () => ({ out: 1 }),
      a: async ({ attempt }) => {
        await gate.promise;
        if (attempt === 1) throw new Error("retry");
        return { x: 0, y: false };
      },
      b: () => ({ out: null }),
      skip: () => ({ out: 1 }),
      alsoSkipped: () => ({ out: 1 }),
      join: ({ inputs }) => ({ out: inputs.map((i) => i.value) }),
    },
  );
  const history = [];
  for await (const event of engine.execute("run", null, {
    maxConcurrency: 2,
    maxAttempts: 2,
  })) {
    history.push([event.nodeKey, event.status]);
    if (event.nodeKey === "b" && event.status === "succeeded") gate.resolve();
    if (event.runOutput)
      expect(event.runOutput).toEqual({ join: { out: [0, false, null] } });
  }
  expect(history).toEqual([
    ["start", "running"],
    ["start", "succeeded"],
    ["a", "running"],
    ["b", "running"],
    ["b", "succeeded"],
    ["a", "failed"],
    ["a", "running"],
    ["a", "succeeded"],
    ["join", "running"],
    ["join", "succeeded"],
  ]);
});

test("invalid concurrency is rejected before claiming a run", async () => {
  const runtime = new WorkflowRuntime({});
  for (const maxConcurrency of [
    0,
    -1,
    1.2,
    NaN,
    Infinity,
    Number.MAX_SAFE_INTEGER + 1,
  ]) {
    await expect(runtime.execute("id", {}, { maxConcurrency })).rejects.toThrow(
      RangeError,
    );
  }
});

for (const terminal of ["failed", "cancelled"]) {
  test(`parallel ${terminal} run closes active attempts and discards late results`, async () => {
    const attempts = new Map();
    const changes = [];
    let run;
    const runtime = new WorkflowRuntime({
      async create(initial) {
        run = { ...initial, id: "id" };
        return run;
      },
      async withRun(_, work) {
        return work({
          run,
          nodes: async () => [node("slow"), node("other"), node("queued")],
          activeAttempts: async () =>
            [...attempts.values()].filter((a) => a.status === "running"),
          saveAttempt: async (a) => {
            attempts.set(a.nodeKey, structuredClone(a));
          },
          saveRun: async (change) => {
            changes.push(change.toStatus);
          },
        });
      },
    });
    await runtime.enqueue("version");
    const slow = Promise.withResolvers();
    const other = Promise.withResolvers();
    const started = Promise.withResolvers();
    const executing = runtime.execute(
      "id",
      {
        slow: () => slow.promise,
        other: () => {
          started.resolve();
          return other.promise;
        },
        queued: () => ({}),
      },
      { maxConcurrency: 2 },
    );
    await started.promise;
    if (terminal === "cancelled") {
      await runtime.cancel("id");
      other.resolve({});
    } else other.reject(new Error("private"));
    expect((await executing).status).toBe(terminal);
    slow.resolve({ out: "late" });
    await Bun.sleep(0);
    expect([...attempts.keys()]).toEqual(["slow", "other"]);
    expect(attempts.get("slow")).toMatchObject({
      status: "cancelled",
      output: null,
      finishedAt: run.finishedAt,
    });
    expect(attempts.get("other").status).toBe(terminal);
    expect(changes).toEqual(["running", terminal]);
    expect(run.output).toBeNull();
  });
}

test("a settled terminal failure prevents refilling a freed slot", async () => {
  const first = Promise.withResolvers();
  const second = Promise.withResolvers();
  const started = Promise.withResolvers();
  const engine = new WorkflowEngine([node("a"), node("b"), node("c")], {
    a: () => first.promise,
    b: () => {
      started.resolve();
      return second.promise;
    },
    c: () => ({}),
  });
  const history = Array.fromAsync(
    engine.execute("r", null, { maxConcurrency: 2 }),
  );
  await started.promise;
  first.resolve({});
  second.reject(new Error("failed"));
  expect((await history).map((e) => [e.nodeKey, e.status])).toEqual([
    ["a", "running"],
    ["b", "running"],
    ["a", "succeeded"],
    ["b", "failed"],
  ]);
});

test("recovery rebuilds conditional routing, skipped parents and saved leaf outputs", async () => {
  const run = {
    id: "r",
    versionId: "v",
    status: "running",
    input: null,
    queuedAt: new Date(),
    startedAt: new Date(),
    finishedAt: null,
  };
  const nodes = [
    node("switch", [edge("active", "yes"), edge("skip", "no")]),
    node("active", [edge("join")]),
    node("skip", [edge("join")]),
    node("join"),
    node("leaf"),
  ];
  const attempts = [
    ["switch", { yes: 0 }],
    ["leaf", { out: false }],
    ["active", { out: 42 }],
  ].map(([nodeKey, output]) => ({
    nodeKey,
    output,
    status: "succeeded",
    attempt: 1,
  }));
  const calls = [];
  const runtime = new WorkflowRuntime({
    withRun: async (_, work, purpose) =>
      work({
        run,
        nodes: async () => nodes,
        recovery:
          purpose === "claim"
            ? { attempts, exhausted: false, replayableKinds: new Set() }
            : undefined,
        saveRun: async () => {},
        saveAttempt: async () => {},
      }),
  });
  const handlers = Object.fromEntries(
    nodes.map(({ kind }) => [
      kind,
      ({ inputs, nodeKey }) => {
        calls.push(nodeKey);
        return { out: inputs.map((i) => i.value) };
      },
    ]),
  );
  const end = await runtime.execute("r", handlers);
  expect(calls).toEqual(["join"]);
  expect(end.output).toEqual({ leaf: { out: false }, join: { out: [42] } });
});

test("a retry restores upstream outputs and prioritizes the failed node over ready siblings", async () => {
  const nodes = [
    node("start", [edge("sibling"), edge("failed")]),
    node("sibling", [edge("join")]),
    node("failed", [edge("join")]),
    node("join"),
  ];
  const run = {
    id: "retry",
    versionId: "v",
    status: "queued",
    input: null,
    queuedAt: new Date(),
    startedAt: null,
    finishedAt: null,
  };
  const calls = [];
  const runtime = new WorkflowRuntime({
    withRun: async (_, work, purpose) =>
      work({
        run,
        nodes: async () => nodes,
        retry:
          purpose === "claim"
            ? {
                nodeKey: "failed",
                attempts: [
                  {
                    versionId: "v",
                    nodeKey: "start",
                    status: "succeeded",
                    output: { out: 12 },
                  },
                ],
              }
            : undefined,
        saveRun: async () => {},
        saveAttempt: async () => {},
      }),
  });
  const handlers = Object.fromEntries(
    nodes.map(({ kind }) => [
      kind,
      ({ nodeKey, inputs }) => {
        calls.push(nodeKey);
        return { out: inputs.reduce((sum, i) => sum + i.value, 0) };
      },
    ]),
  );
  const result = await runtime.execute(run.id, handlers);
  expect(calls).toEqual(["failed", "sibling", "join"]);
  expect(result.output).toEqual({ join: { out: 24 } });
});

test("restored ancestors are readable in isolation while skipped nodes and siblings stay hidden", async () => {
  const { ExecutionPlan } = await import("../src/planning/execution-plan");
  const plan = new ExecutionPlan(
    [
      node("root", [edge("left"), edge("right"), edge("skipped", "other")]),
      node("left", [edge("end")]),
      node("right"),
      node("skipped", [edge("end")]),
      node("end"),
    ],
    {
      root: () => ({}),
      left: () => ({}),
      right: () => ({}),
      skipped: () => ({}),
      end: ({ getNodeOutput }) => {
        const copy = getNodeOutput("root");
        copy.out.id = 9;
        return {
          out: {
            id: getNodeOutput("root").out.id,
            sibling: getNodeOutput("right") ?? null,
            skipped: getNodeOutput("skipped") ?? null,
          },
        };
      },
    },
  );
  const saved = new Map([
    ["root", { out: { id: 1 } }],
    ["left", { out: 2 }],
    ["right", { out: 3 }],
  ]);
  const step = plan.schedule("run", {}, saved, "end").next();
  expect(step.nodeKey).toBe("end");
  expect(await step.invoke(1)).toEqual({
    out: { id: 1, sibling: null, skipped: null },
  });
  expect(saved.get("root").out.id).toBe(1);
});
