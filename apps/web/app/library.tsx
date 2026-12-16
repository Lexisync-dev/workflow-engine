"use client";

import type { Workflow } from "@workflow/contracts";
import { useEffect, useRef, useState } from "react";
import { changeWorkflow } from "./actions";

type Selection = { workflow?: Workflow; deleting?: boolean };

export function Library({ workflows }: { workflows: Workflow[] }) {
  const [selected, setSelected] = useState<Selection | null>(null);
  const create = () => setSelected({});
  return (
    <>
      <div className="bar heading">
        <h1>
          Workflows <small>{workflows.length}</small>
        </h1>
        <button type="button" onClick={create}>
          + New workflow
        </button>
      </div>
      {workflows.length === 0 ? (
        <section className="empty">
          <div className="diagram" aria-hidden="true">
            <span>01</span>→<span>02</span>→<span>03</span>
          </div>
          <h2>Build your first workflow</h2>
          <p>
            Give it a name and add AI prompts in the order you want to use them.
          </p>
          <button type="button" onClick={create}>
            Create workflow
          </button>
        </section>
      ) : (
        <div className="grid">
          {workflows.map((workflow) => (
            <article key={workflow.id}>
              <div className="bar">
                <small>
                  {workflow.steps.length}{" "}
                  {workflow.steps.length === 1 ? "step" : "steps"}
                </small>
                <time dateTime={workflow.updatedAt}>
                  Updated {workflow.updatedAt.slice(0, 10)}
                </time>
              </div>
              <h2>{workflow.name}</h2>
              <p>{workflow.description || "No description"}</p>
              <div className="bar">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setSelected({ workflow })}
                >
                  View & edit
                </button>
                <button
                  type="button"
                  className="danger"
                  onClick={() => setSelected({ workflow, deleting: true })}
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      {selected && <Editor {...selected} close={() => setSelected(null)} />}
    </>
  );
}

function Editor({
  workflow,
  deleting,
  close,
}: Selection & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState(
    () => workflow?.steps.map((text, id) => ({ text, id })) ?? [],
  );
  const nextId = useRef(steps.length);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          setBusy(true);
          try {
            const message = await changeWorkflow(form);
            if (message) setError(message);
            else close();
          } catch {
            setError(
              "Could not confirm changes. Refresh to check the workflow.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <input type="hidden" name="id" value={workflow?.id ?? ""} />
        <input
          type="hidden"
          name="action"
          value={deleting ? "delete" : "save"}
        />
        <h2 id="title">
          {deleting
            ? "Delete workflow?"
            : workflow
              ? "Edit workflow"
              : "New workflow"}
        </h2>
        <fieldset disabled={busy}>
          {deleting ? (
            <p>
              “{workflow?.name}” and all its steps will be permanently deleted.
            </p>
          ) : (
            <>
              <label>
                Name
                <input
                  name="name"
                  required
                  maxLength={120}
                  defaultValue={workflow?.name}
                  placeholder="Weekly research summary"
                />
              </label>
              <label>
                Description
                <textarea
                  name="description"
                  maxLength={1000}
                  defaultValue={workflow?.description}
                  placeholder="What does this workflow do?"
                />
              </label>
              {steps.map(({ id, text }, i) => (
                <div key={id}>
                  <div className="bar">
                    <label htmlFor={`step-${id}`}>Prompt {i + 1}</label>
                    <button
                      type="button"
                      className="danger"
                      onClick={() => setSteps(steps.filter((s) => s.id !== id))}
                    >
                      Remove
                    </button>
                  </div>
                  <textarea
                    id={`step-${id}`}
                    name="step"
                    defaultValue={text}
                    required
                    maxLength={4000}
                    rows={3}
                  />
                </div>
              ))}
              <button
                type="button"
                className="secondary"
                disabled={steps.length >= 50}
                onClick={() =>
                  setSteps([...steps, { id: nextId.current++, text: "" }])
                }
              >
                + Add prompt
              </button>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <footer>
            <button type="button" className="secondary" onClick={close}>
              Cancel
            </button>
            <button type="submit" className={deleting ? "delete" : ""}>
              {busy
                ? "Working…"
                : deleting
                  ? "Delete workflow"
                  : workflow
                    ? "Save changes"
                    : "Create workflow"}
            </button>
          </footer>
        </fieldset>
      </form>
    </dialog>
  );
}
