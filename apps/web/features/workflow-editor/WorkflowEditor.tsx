"use client";
import { ReactFlowProvider } from "@xyflow/react";
import { RunHistory } from "../executions/RunHistory";
import { EditorHeader } from "./EditorHeader";
import { EditorPanel } from "./EditorPanel";
import styles from "./playground.module.css";
import { useEditor } from "./useEditor";
import { WorkflowCanvas } from "./WorkflowCanvas";
export default function WorkflowEditor() {
  return (
    <ReactFlowProvider>
      <Editor />
    </ReactFlowProvider>
  );
}

function Editor() {
  const editor = useEditor();
  const {
    history,
    version,
    setHistory,
    dirty,
    setRunId,
    setResult,
    setError,
    busy,
  } = editor;
  return (
    <main>
      {history && version && (
        <RunHistory
          workflow={version}
          close={() => setHistory(false)}
          onNewRun={(id, versionNo) => {
            if (
              !dirty &&
              version.published &&
              version.versionNo === versionNo
            ) {
              setRunId(id);
              setResult(null);
              setError("");
            }
          }}
        />
      )}
      <EditorHeader {...editor} />
      <div className={styles.layout} inert={busy}>
        <WorkflowCanvas {...editor} />
        <EditorPanel {...editor} />
      </div>
    </main>
  );
}
