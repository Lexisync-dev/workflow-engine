import { createMachine } from "./machine";

export {
  createMachine,
  InvalidTransitionError,
  type TransitionTable,
} from "./machine";

export const runStatuses = Object.freeze([
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
] as const);

export type RunStatus = (typeof runStatuses)[number];
export type AttemptStatus = Exclude<RunStatus, "queued">;
export type AttemptEvent = "succeed" | "fail" | "cancel";
export type RunEvent = "start" | AttemptEvent;

const attemptRules = {
  running: { succeed: "succeeded", fail: "failed", cancel: "cancelled" },
  succeeded: {},
  failed: {},
  cancelled: {},
} as const;

export const runMachine = createMachine<RunStatus, RunEvent>("queued", {
  queued: { start: "running", cancel: "cancelled" },
  ...attemptRules,
});

export const attemptMachine = createMachine<AttemptStatus, AttemptEvent>(
  "running",
  attemptRules,
);

interface Timing {
  startedAt: Date | null;
  finishedAt: Date | null;
}

export interface RunState extends Timing {
  status: RunStatus;
  queuedAt: Date;
}

export interface AttemptState extends Timing {
  status: AttemptStatus;
  startedAt: Date;
}

function timestamp(at: Date, earliest?: Date) {
  if (!Number.isFinite(at.getTime()) || (earliest && at < earliest)) {
    throw new RangeError(
      "Transition time must be valid and cannot precede the current state.",
    );
  }
  return new Date(at.getTime());
}

/** Return only the fields owned by the FSM. Never mutate the source record. */
export function transitionRun(
  run: RunState,
  event: RunEvent,
  at: Date,
): RunState {
  const status = runMachine.transition(run.status, event);
  const queuedAt = timestamp(run.queuedAt);
  if (
    run.finishedAt !== null ||
    (run.status === "queued") !== (run.startedAt === null)
  ) {
    throw new TypeError("Run timestamps do not match its status.");
  }
  const previousStart = run.startedAt && timestamp(run.startedAt, queuedAt);
  const time = timestamp(at, previousStart ?? queuedAt);
  return {
    status,
    queuedAt,
    startedAt: event === "start" ? time : previousStart,
    finishedAt: runMachine.isTerminal(status) ? time : null,
  };
}

export function transitionAttempt(
  attempt: AttemptState,
  event: AttemptEvent,
  at: Date,
): AttemptState {
  const status = attemptMachine.transition(attempt.status, event);
  if (attempt.finishedAt !== null)
    throw new TypeError("Running attempt already has a finish time.");
  const startedAt = timestamp(attempt.startedAt);
  return { status, startedAt, finishedAt: timestamp(at, startedAt) };
}
