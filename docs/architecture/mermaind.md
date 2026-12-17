# Workflow Engine Architecture

## System Overview

```mermaid
flowchart LR
    Client[Client / UI] -->|Create and manage workflows| API[API Gateway]
    API --> Auth[Authentication & Authorization]
    Auth --> Service[Workflow Service]

    Service --> Store[(Workflow & State Store)]
    Service --> Queue[(Message Queue)]
    Queue --> Scheduler[Workflow Scheduler]
    Scheduler --> Dispatcher[Task Dispatcher]
    Dispatcher --> Queue

    Queue --> Workers[Workflow Workers]
    Workers --> Actions[External Actions & Services]
    Actions --> Workers

    Workers --> Store
    Scheduler --> Store

    Service --> Events[Event Bus]
    Workers --> Events
    Events --> Observability[Logs, Metrics & Tracing]
```

## Workflow Execution Flow

```mermaid
sequenceDiagram
    participant C as Client
    participant API as API Gateway
    participant W as Workflow Service
    participant S as State Store
    participant Q as Message Queue
    participant X as Worker

    C->>API: Submit workflow
    API->>W: Create workflow request
    W->>S: Persist workflow definition
    W->>S: Create workflow run
    W->>Q: Publish workflow-started event

    loop Each executable step
        Q->>X: Dispatch task
        X->>S: Read task and workflow state
        X->>X: Execute task
        X->>S: Save task result
        X->>Q: Publish task-completed event
        Q->>W: Process event
        W->>S: Update workflow state
    end

    W->>S: Mark workflow complete
    W-->>API: Return final status
    API-->>C: Workflow result
```

## Workflow State Machine

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Scheduled: Submit
    Draft --> Cancelled: Cancel

    Scheduled --> Running: Task ready
    Running --> Paused: Pause
    Paused --> Running: Resume

    Running --> Waiting: Await external event
    Waiting --> Running: Event received

    Running --> Completed: All tasks succeed
    Running --> Failed: Task fails
    Running --> Cancelled: Cancel
    Waiting --> Cancelled: Cancel

    Failed --> Running: Retry
    Completed --> [*]
    Cancelled --> [*]
```

## Component Responsibilities

```mermaid
flowchart TB
    subgraph ControlPlane[Control Plane]
        API[API & Validation]
        Definitions[Workflow Definitions]
        RunManager[Run Manager]
        State[Workflow State]
    end

    subgraph ExecutionPlane[Execution Plane]
        Scheduler[Scheduler]
        Queue[Task Queue]
        Workers[Workers]
        Integrations[External Integrations]
    end

    subgraph Platform[Platform Services]
        Store[(Persistent Store)]
        Events[(Event Bus)]
        Monitoring[Monitoring & Audit]
    end

    API --> RunManager
    Definitions --> RunManager
    RunManager --> Scheduler
    Scheduler --> Queue
    Queue --> Workers
    Workers --> Integrations

    RunManager --> Store
    Workers --> Store
    Scheduler --> Store
    RunManager --> Events
    Workers --> Events
    Events --> Monitoring

<!-- remmember to add mermaid diagram  -->
```
