# Run lifecycle

```mermaid
stateDiagram-v2
    [*] --> queued
    queued --> running: start
    queued --> cancelled: cancel
    running --> succeeded: succeed
    running --> failed: fail
    running --> cancelled: cancel
    cancelled --> [*]
    failed --> [*]
    succeeded --> [*]
```

The [FSM](../../packages/fsm/src) keeps terminal runs immutable. Retry and rerun each create a new queued run. Retry references successful upstream outputs. Rerun starts from the trigger.

## Interrupted execution

```mermaid
flowchart TD
    Delivery --> Lock[Lock run row]
    Lock --> State{Current state}
    State -->|Queued| Claim[Start and grant lease]
    State -->|Terminal or live lease| Ignore[Ignore duplicate]
    State -->|Expired lease| Check{Recovery allowed?}
    Check -->|No| Fail[Fail safely]
    Check -->|Yes| Restore[Replace token and restore outputs]
    Restore --> Schedule[Schedule ready nodes]
    Claim --> Schedule
    Schedule --> Commit{Still owns lease?}
    Commit -->|No| Stop[Discard stale write]
    Commit -->|Yes| Save[Persist attempt outcome]
```

A takeover preserves the run ID and running state. The lease expires after 30 seconds and renews every 10 seconds. Recovery permits at most three takeovers and checks the [replay policy](../../packages/nodes/src/registry.ts).
