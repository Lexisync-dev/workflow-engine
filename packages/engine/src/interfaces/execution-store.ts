import type { RunRecord, RunTransaction } from "./run-transaction"; // Serialize callbacks per run and commit their writes together or roll them back.
export interface ExecutionStore<R extends RunRecord = RunRecord> {
  create(run: Omit<RunRecord, "id">): Promise<R>;
  withRun<T>(
    id: string,
    work: (tx: RunTransaction<R>) => Promise<T>,
    purpose?: "claim",
  ): Promise<T>;
}
