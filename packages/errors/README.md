# Workflow error handling

The [shared policy](src/index.ts) controls which nodes can handle errors or run another attempt. Each policy is local to a node. The default is to stop on the first failure. Existing published graphs need no changes.

## Try it in the builder

1. Connect Manual Trigger to Math. Set the manual JSON to `{}` and add 1 to a missing field named `total`.
2. In Math → Error handling, choose **Use separate Error output**. Connect Success to Output and Error to **Stop and Error**. Enter code `ORDER_INVALID` and message `Order total is missing.`.
3. Set retries to 2, initial delay to 5 seconds and backoff to double. **Test** runs all three attempts immediately. **Run** on the published version waits at least 5 and 10 seconds between attempts.
4. Check History. The two failed attempts precede the handled result. Stop and Error then fails the run with the configured message. Change the input to `{"total":10}` to see the success route instead.

To recover without failing the run, connect the Error port to a fallback node such as Output. **Continue on normal output** sends the same error object along the existing wire.

## Graph contract

Stop and Error has kind `stopAndError`, one input, no output and settings `{"code":"ORDER_INVALID","message":"Order total is missing."}`. The code starts with an uppercase letter and contains up to 48 uppercase letters, digits or underscores. The trimmed message contains 1–500 characters on one line. Both are visible to workflow users. Use fixed text without secrets. There is no expression interpolation. Preview and published runs return the same formatted error. An intentional stop cannot be retried from the failed node.

Eligible transformations and collection operations accept these optional string settings. See [the eligibility list](src/index.ts) for the exact kinds.

| Key        | Default | Values                                      |
| ---------- | ------- | ------------------------------------------- |
| onError    | stop    | stop, continue, route                       |
| retries    | 0       | 0–5 additional attempts                     |
| retryDelay | 1       | 0–3600 whole seconds before the first retry |
| backoff    | fixed   | fixed, exponential                          |

- A route requires an `error` connection at publish and test time. Success uses `out`. Only the emitted branch executes. Continue emits on `out`. Both handled modes replace the result with `{"error":{"code":"NODE_FAILED","message":"Node execution failed.","nodeKey":"calc"}}`. Exceptions, credentials and input values are excluded.
- The final handled attempt successfully emits an output and stores a sanitized message. This lets checkpoint recovery and retries reuse the routed output. The run result marks that attempt with `handled: true`. The canvas and history distinguish it from ordinary success. A failure left unhandled terminates the run.
- HTTP Request supports all three error modes. Automatic HTTP retries remain disabled because the earlier request might have taken effect. Trigger nodes, multi-output routers, Wait, Loop Over Items and terminal nodes do not accept these settings.
- Fixed delays stay constant. Exponential delays double each time. Zero means immediate. A positive delay uses [durable Wait](../../docs/WAIT.md) and pauses the entire run. The failed attempt and deadline commit together. A replacement worker restores committed outputs and resumes the same node on the next attempt. Scheduler and queue latency can increase elapsed time. Cancellation remains available. Preview skips elapsed delays.
- Node retries are distinct from queue delivery attempts, lease recovery and the user requesting a new run from a failed node.

The [integration test](../../tests/integration/error-policy.test.ts) covers published execution, validation, safe routing, retry timing and cancellation.
