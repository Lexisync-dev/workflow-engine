# Developing a workflow node

```mermaid
flowchart TD
    Kind[Add kind to shared types] --> Definition[Define configuration and ports]
    Definition --> Editor[Render controls and validate connections]
    Definition --> API[Validate publication]
    Kind --> Handler[Implement server handler]
    Handler --> Policy[Review preview, retry and replay safety]
    Editor --> Test[Exercise a saved graph]
    API --> Test
    Policy --> Test
    Test --> Local[Run with in-process API]
    Test --> Queue[Run with BullMQ worker]
    Local --> Inspect[Check history and node outputs]
    Queue --> Inspect
```

Start with [node definitions](../../packages/node-definitions/readme.md) and [server handlers](../../packages/nodes/readme.md). Run `bun run check:boundaries` before the [repository checks](../../README.md).
