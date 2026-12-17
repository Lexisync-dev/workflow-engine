# Workflow platform

## Services and packages

```mermaid
flowchart LR
    Browser --> Web[Next.js editor]
    Web --> API[NestJS API]
    API --> Definitions[Drafts and publication]
    Definitions --> DB[(PostgreSQL)]
    API -->|preview or in-process| Coordinator[Workflow orchestrator]
    API -->|queue mode| Redis[(Redis and BullMQ)]
    Redis --> Worker
    Worker --> Coordinator
    Coordinator --> Runtime[Workflow runtime]
    Runtime --> Graph
    Runtime --> FSM
    Runtime --> Handlers[Node handlers]
    Runtime --> Store[TypeORM execution store]
    Store --> DB
```

The API verifies production credentials. Drafts, published versions, run state and node attempts live in PostgreSQL. Redis carries run IDs. Preview writes use a transaction that always rolls back.

## Starting a published run

```mermaid
sequenceDiagram
    participant UI as Editor
    participant API as API
    participant DB as PostgreSQL
    participant Q as BullMQ
    participant W as Worker
    participant O as Orchestrator
    UI->>API: Start published version
    API->>DB: Verify workspace and commit queued run
    alt Queue mode
        API->>Q: Publish run ID
        Q->>W: Deliver job
        W->>O: Execute with lease
    else In-process mode
        API->>O: Schedule local scan
    end
    API-->>UI: Run ID and dispatch result
    O->>DB: Lock run and claim ownership
    loop Each reachable node
        O->>DB: Record attempt and inputs
        O->>DB: Commit outcome under lease
    end
    O->>DB: Commit final status and transition
    UI->>API: Fetch history and attempt details
    API->>DB: Read scoped run
    API-->>UI: Status, inputs and outputs
```

See the [run state diagram](../execution-engine/mermaind.md) and [database relationships](../database/README.md#relationships).
