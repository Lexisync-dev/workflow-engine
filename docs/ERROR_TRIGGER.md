# Error Trigger

Use a separate workflow to respond when a published workflow fails. A source can have one active handler. The handler may watch one other workflow in the same workspace.

## Try it

1. Save and publish a source with **Manual trigger → Stop and Error** and code `INVALID_ORDER`.
2. Create another workflow with **Error Trigger → Output**. Choose the saved source from the trigger settings. Test uses a synthetic failure and creates no history.
3. Save and publish the handler. Choose **Activate error trigger** on the trigger. Publishing alone leaves the active version unchanged.
4. Run the source. Open History on the handler after a scheduler cycle. The handler input includes the failed run ID and the code. Its run has a separate ID. Refresh History if it was already open.
5. To stop future admissions, deactivate the handler. Already queued handlers stay queued. To change settings, publish and activate the new version.

Only the final transition to failed counts. Retries, handled errors, waiting, cancellations and successful runs do not trigger a handler. A failed Error Trigger version cannot start another handler, including when rerun. Manual dispatch of an Error Trigger version returns 409.

## Data and activation

A node of kind `errorTrigger` has string setting `sourceWorkflowId`, no incoming ports and one `out` port. The output contains `workflowId`, `versionId`, `runId`, `failedAt`, nullable `nodeKey` and `code`. Generic failures use `WORKFLOW_FAILED`. Stop and Error supplies the configured code. Keep codes and node IDs free of secrets. Free-form messages, exception text and source input/output are excluded.

GET and POST `/playground/workflows/:id/error-trigger` operate on the handler workflow. POST requires `action` (activate or deactivate), the current positive integer `revision` and expected `activeVersionId` (UUID or null). Both return `activeVersionId`, `activeVersionNo` and `sourceWorkflowId`, all null when inactive. A stale revision, competing assignment or another active trigger on the same workflow returns 409. The history summary and detail expose optional `errorOf` for automatically admitted runs.

## Delivery and operations

The [failure transaction](../packages/database/src/repositories/error-handler.repository.ts) inserts a queued run pinned to the active version. A unique foreign key on `workflow_runs.error_of` permits one automatic handler per failure. In queue mode, [the scheduler](../apps/api/src/scheduler.ts) republishes up to 100 queued handler IDs each cycle until claimed. In-process execution uses the existing queued-run scan. BullMQ job IDs and locked claims protect against duplicate delivery. External effects retain their usual retry and idempotency constraints.

Roll out the migrated API, worker and scheduler together. Before downgrading, disable handlers and drain pending runs. Downgrade removes activation records and the lineage column. See [integration coverage](../tests/integration/error-trigger.test.ts).
