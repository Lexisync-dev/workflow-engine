import type { NodeExecutor } from "@workflow/engine";
import { type TransformKind, transform } from "@workflow/node-definitions";
import { data } from "../input";

export function transformation(kind: TransformKind): NodeExecutor {
  return (ctx) => ({ out: transform(kind, ctx.config, data(ctx)) });
}
