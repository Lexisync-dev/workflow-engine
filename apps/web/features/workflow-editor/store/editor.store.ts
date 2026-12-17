import type { PlaygroundResult, PlaygroundVersion } from "@workflow/contracts";

export interface EditorSession {
  name: string;
  version: PlaygroundVersion | null;
  dirty: boolean;
  runId: string | null;
  preview: PlaygroundResult | null;
}

type Action =
  | { type: "restore"; draft: Partial<Omit<EditorSession, "preview">> }
  | { type: "edit"; name?: string }
  | { type: "reset"; sample: boolean }
  | { type: "saved"; version: PlaygroundVersion; runId?: string | null }
  | { type: "track"; runId: string; versionNo: number }
  | { type: "preview"; result: PlaygroundResult | null };

export const initialSession: EditorSession = {
  name: "Untitled workflow",
  version: null,
  dirty: true,
  runId: null,
  preview: null,
};

export function sessionReducer(
  state: EditorSession,
  action: Action,
): EditorSession {
  switch (action.type) {
    case "restore": {
      const {
        version = null,
        name = initialSession.name,
        dirty = true,
        runId = null,
      } = action.draft;
      return {
        version,
        name,
        dirty,
        runId: !dirty && version?.published ? runId : null,
        preview: null,
      };
    }
    case "edit":
      return {
        ...state,
        name: action.name ?? state.name,
        dirty: true,
        runId: null,
        preview: null,
      };
    case "reset":
      return {
        ...initialSession,
        name: action.sample ? "Example workflow" : initialSession.name,
      };
    case "saved":
      return {
        version: action.version,
        name: action.version.name,
        dirty: false,
        runId: action.runId ?? null,
        preview: null,
      };
    case "track":
      // An old version can be rerun in history while another version is on the canvas.
      if (
        state.dirty ||
        !state.version?.published ||
        state.version.versionNo !== action.versionNo
      )
        return state;
      return { ...state, preview: null, runId: action.runId };
    case "preview":
      return { ...state, runId: null, preview: action.result };
  }
}
