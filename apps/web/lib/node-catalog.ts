import type { PlaygroundKind } from "@workflow/contracts";
import { definitions } from "@workflow/node-definitions";

import {
  Braces,
  Calculator,
  GitBranch,
  Merge,
  MousePointerClick,
  Variable,
} from "lucide-react";

export const catalog = {
  manual: { ...definitions.manual, icon: MousePointerClick },
  set: { ...definitions.set, icon: Variable },
  math: { ...definitions.math, icon: Calculator },
  condition: { ...definitions.condition, icon: GitBranch },
  merge: { ...definitions.merge, icon: Merge },
  output: { ...definitions.output, icon: Braces },
};
export const kinds = Object.keys(catalog) as PlaygroundKind[];
