"use client";
import type { SavedPlayground } from "@workflow/contracts";

import type { Creation } from "./utils/drafts";

type EditorProps = {
  creation?: Creation;
  initial?: SavedPlayground;
  showHistory?: boolean;
};

import { ReactFlowProvider } from "@xyflow/react";
import { ExecutionHistory } from "../executions/components/ExecutionHistory";
import { EditorPanel } from "./components/EditorPanel";
import { WorkflowCanvas } from "./components/WorkflowCanvas";
import { WorkflowHeader } from "./components/WorkflowHeader";
import { useWorkflow } from "./hooks/useWorkflow";
import styles from "./playground.module.css";
export default function WorkflowEditor(props: EditorProps) {
  return (
    <ReactFlowProvider>
      <Editor {...props} />
    </ReactFlowProvider>
  );
}

function Editor({ initial, showHistory, creation }: EditorProps) {
  const editor = useWorkflow(initial, showHistory, creation);
  const { history, version, setHistory, trackRun, busy } = editor;
  return (
    <main>
      {history && version && (
        <ExecutionHistory
          workflow={version}
          close={() => setHistory(false)}
          onNewRun={trackRun}
        />
      )}
      <WorkflowHeader {...editor} />
      <div className={styles.layout} inert={busy}>
        <WorkflowCanvas {...editor} />
        <EditorPanel {...editor} />
      </div>
    </main>
  );
}
