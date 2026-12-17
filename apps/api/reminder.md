## Implementation notes

See the [API access guide](docs.md), [execution settings](../../README.md#execute-a-published-workflow), [run lifecycle](../../docs/execution-engine/mermaind.md) and [integration tests](../../tests/integration). Local access is open. Production requires a bearer token. Execution uses one workspace and defaults to BullMQ.

A failed handoff to Redis can require manual redispatch of the committed run ID. Handler timeouts are cooperative. Only explicitly replayable handlers can restart after an ambiguous interruption. Review external effects before enabling retries.

# NestJS API Reliability

- Validate and transform all incoming data with DTOs and `class-validator`/`class-transformer`.
- Configure a global `ValidationPipe` with `whitelist: true`, `forbidNonWhitelisted: true`, and `transform: true`.
- Validate environment configuration at startup and fail fast when required values are missing or invalid.
- Use consistent exception handling and response formats; never expose stack traces or sensitive details to clients.
- Use database transactions for related writes, and ensure retries cannot duplicate non-idempotent operations.
- Apply authentication, authorization, and request-size limits to endpoints as appropriate.
- Test valid and invalid requests, authorization failures, database errors, and critical reliability behavior.

# Workflow Orchestration and Execution

- Build an orchestrator that manages workflow definitions and coordinates workflow-run execution.
- Route all workflow execution through the orchestrator; callers must not invoke the workflow engine directly.
- Support both in-process execution and queue-backed execution, configurable for deployment needs; queue workers should allow execution to scale independently of the API.
- Select in-process or queue-backed execution mode using an environment variable, and validate the setting at startup.
- Track each run durably with a unique run ID, workflow/version reference, current status, progress, timestamps, and error information.
- Define and enforce valid lifecycle transitions, such as queued, running, succeeded, failed, and cancelled.
- Make queued jobs durable and execution retry-safe: use bounded retries with backoff and idempotency protections to avoid duplicate side effects.
- Provide APIs to start, inspect, and cancel runs, enforcing authentication and authorization.
- Handle timeouts, worker or process restarts, graceful shutdown, and recovery of interrupted runs.
- Keep long-running workflow execution from blocking API request handling; ensure in-process tasks yield appropriately and queue mode uses workers.
- Test both execution modes, including lifecycle transitions, retries, duplicate delivery, cancellation, restart recovery, and failures.
