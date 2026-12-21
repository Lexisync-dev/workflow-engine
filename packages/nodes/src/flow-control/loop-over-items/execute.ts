import type { NodeContext, Outputs } from "@workflow/engine";
import { type LoopBatch, loopBatches, readCollection } from "@workflow/items";
import { checkJson, loopOptions } from "@workflow/node-definitions";
import { data } from "../../input";

export interface LoopJournal {
  load(): Promise<LoopBatch[]>;
  save(batch: LoopBatch): Promise<void>;
}

export async function execute(
  ctx: NodeContext,
  journal?: LoopJournal,
): Promise<Outputs> {
  const input = readCollection(data(ctx));
  const options = loopOptions(ctx.config);
  const saved = await journal?.load();
  const batches = loopBatches(input, options, saved);
  while (true) {
    ctx.signal?.throwIfAborted();
    const next = batches.next();
    if (next.done) {
      checkJson(next.value);
      return { out: next.value };
    }
    if (journal) await journal.save(next.value);
  }
}
