import { expect, test } from "bun:test";
import {
  attemptMachine,
  createMachine,
  InvalidTransitionError,
  runMachine,
  runStatuses,
  transitionAttempt,
  transitionRun,
} from "../src/index.ts";

const queued = Object.freeze({
  status: "queued",
  queuedAt: new Date(100),
  startedAt: null,
  finishedAt: null,
});
const running = transitionRun(queued, "start", new Date(200));

test("run transitions cover every state and event", () => {
  const valid = new Map([
    ["queued:start", "running"],
    ["queued:cancel", "cancelled"],
    ["running:suspend", "waiting"],
    ["waiting:resume", "running"],
    ["waiting:cancel", "cancelled"],
    ["running:cancel", "cancelled"],
    ["running:fail", "failed"],
    ["running:succeed", "succeeded"],
  ]);
  expect(runMachine.initial).toBe("queued");
  for (const state of runStatuses) {
    for (const event of [
      "start",
      "suspend",
      "resume",
      "cancel",
      "fail",
      "succeed",
    ]) {
      const target = valid.get(`${state}:${event}`);
      expect(runMachine.can(state, event)).toBe(!!target);
      expect(runMachine.events(state).includes(event)).toBe(!!target);
      if (target) expect(runMachine.transition(state, event)).toBe(target);
      else
        expect(() => runMachine.transition(state, event)).toThrow(
          InvalidTransitionError,
        );
    }
  }
});

test("cancelling a queued run leaves its start time empty", () => {
  expect(transitionRun(queued, "cancel", new Date(100))).toEqual({
    ...queued,
    status: "cancelled",
    finishedAt: new Date(100),
  });
});

test("transition results own their timestamps and retain the start time", () => {
  const end = new Date(300);
  const finished = transitionRun(running, "succeed", end);
  end.setTime(0);
  expect(finished.finishedAt).toEqual(new Date(300));
  expect(finished.startedAt).toEqual(new Date(200));
  expect(finished.startedAt).not.toBe(running.startedAt);
  expect(running.finishedAt).toBeNull();
  expect(queued.startedAt).toBeNull();
});

test("attempts start running and retries cannot reopen terminal records", () => {
  expect(attemptMachine.initial).toBe("running");
  expect(() => attemptMachine.events("queued")).toThrow("Unknown state");
  for (const [event, status] of [
    ["succeed", "succeeded"],
    ["fail", "failed"],
    ["cancel", "cancelled"],
  ]) {
    const result = transitionAttempt(running, event, new Date(300));
    expect(result).toEqual({
      status,
      startedAt: new Date(200),
      finishedAt: new Date(300),
    });
    expect(attemptMachine.isTerminal(status)).toBe(true);
    expect(runMachine.isTerminal(status)).toBe(true);
    expect(() => transitionAttempt(result, "start", new Date(400))).toThrow(
      InvalidTransitionError,
    );
  }
});

test("invalid dates and inconsistent records are rejected", () => {
  expect(() => transitionRun(queued, "start", new Date(99))).toThrow(
    RangeError,
  );
  expect(() => transitionRun(running, "fail", new Date(199))).toThrow(
    RangeError,
  );
  expect(() =>
    transitionRun({ ...running, startedAt: null }, "cancel", new Date(300)),
  ).toThrow(TypeError);
  expect(() =>
    transitionRun(
      { ...running, startedAt: new Date(50) },
      "cancel",
      new Date(300),
    ),
  ).toThrow(RangeError);
  expect(() =>
    transitionAttempt(running, "fail", new Date(Number.NaN)),
  ).toThrow(RangeError);
  expect(() =>
    transitionAttempt(
      { ...running, finishedAt: new Date(300) },
      "cancel",
      new Date(400),
    ),
  ).toThrow(TypeError);
});

test("custom machines snapshot rules and reject unknown targets and events", () => {
  const rules = { draft: { publish: "live" }, live: {} };
  const machine = createMachine("draft", rules);
  rules.draft.publish = "draft";
  expect(machine.transition("draft", "publish")).toBe("live");
  expect(machine.can("draft", "constructor")).toBe(false);
  expect(() => createMachine("missing", rules)).toThrow("Unknown state");
  expect(() =>
    createMachine("draft", { draft: { publish: "missing" } }),
  ).toThrow("Unknown target");
});
