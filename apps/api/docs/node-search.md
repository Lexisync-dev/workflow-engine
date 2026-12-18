# Future Enhancement: Node Search Scalability

As the number of workflow nodes grows, database-backed lookups may become a performance bottleneck. Plan to introduce a dedicated search engine such as **Typesense** or **Elasticsearch** to provide fast, scalable, and relevant node discovery.

## Goals

- Support full-text search across node names, descriptions, categories, tags, and metadata.
- Preserve accurate filtering by node type, status, owner, and other structured fields.
- Reduce database load for search-heavy operations.
- Return results quickly and reliably as the node collection scales.
- Keep the search index consistent with the primary database.

## Implementation Reminder

- Define a clear node indexing schema and synchronization strategy.
- Index newly created nodes and update or remove documents when nodes change or are deleted.
- Use a queue or event-driven mechanism for asynchronous indexing where appropriate.
- Implement reindexing and recovery procedures for migrations or index failures.
- Start with a focused MVP (Typesense for a lightweight setup or Elasticsearch for a full observability stack), then measure latency and relevance.
- Keep the existing database search as a fallback until indexing and search behavior are verified.
