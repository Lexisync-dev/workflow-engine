import { createContext } from "react";

// The mapper stays owned by its expression field so validation, caret and
// drag state are identical in the sidebar and the expanded editor.
export const MappingTarget = createContext<HTMLDivElement | null>(null);
