import type { NodeExecutor } from "@workflow/engine";
import { data } from "../../input";
export const execute: NodeExecutor = (ctx) => ({ out: data(ctx) });
