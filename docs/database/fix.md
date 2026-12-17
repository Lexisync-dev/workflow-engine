# Schema verification

Run `sh docs/database/verify.sh` from the repository root after installing dependencies. Configure the PostgreSQL connection in the root `.env`. The test role must be able to create a database. The [fixture](../../tests/integration/fixtures/database.ts) creates a temporary database and drops it after the tests.

The [migration tests](../../tests/integration/migrations.test.ts) exercise the historical upgrade, published graph constraints, attempt ownership and workspace isolation. The fresh installation check uses [databaseOptions](../../packages/database/src/options.ts), verifies that no migration remains pending and runs [schema.sql](schema.sql). It compares mapped columns with PostgreSQL and checks the retry table, key indexes, retry constraint and publication triggers.

See the [complete relationship diagram](README.md#relationships). Retry lineage uses these references.

```mermaid
erDiagram
    workflow_runs ||--o{ node_attempts : records
    workflow_runs ||--o{ reused_node_outputs : consumes
    node_attempts ||--o{ reused_node_outputs : supplies
    workflow_runs o|--o{ workflow_runs : retry_of
    workflow_runs o|--o{ workflow_runs : rerun_of
```

The migration creates `reused_node_outputs` directly. TypeORM has ten mapped entities. Its migration ledger is separate from the eleven application tables.
