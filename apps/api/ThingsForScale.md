## Redis caching plan

### Goals and assessment

- Profile API and database queries first; target repeated, read-heavy queries with measurable latency or database-load impact.
- Keep the database as the source of truth. Redis is an optional cache, and API behavior must remain correct when Redis is unavailable.
- Record freshness and consistency requirements for each candidate dataset before choosing a TTL or invalidation policy.

### Read strategy

- Start with cache-aside: check Redis, query the database on a miss, then cache the result with an explicit TTL.
- Consider workflow definitions, published workflow versions, and stable reference data as candidates after profiling.
- Avoid caching rapidly changing execution state or authorization results unless stale reads are explicitly safe.
- Cache successful results by default. Cache not-found results only when useful, with a short TTL.
- Use bounded Redis timeouts and fall back to the database on cache errors. Protect expensive hot keys against stampedes with request coalescing or another measured approach.

### Write and invalidation strategy

- Write to the database first; after a successful commit, invalidate affected cache keys. Do not treat Redis as the durable write store.
- Keep invalidation in the shared service/repository path used by every relevant mutation.
- For multi-key changes or cross-service updates, use versioned keys or a transactional outbox/event consumer so invalidation can be retried. Document any resulting consistency window.
- Begin with invalidation rather than write-through or write-behind; introduce other write strategies only to meet a measured requirement.

### Key and value schema

- Use a namespaced, versioned key convention, such as `api:v1:{tenantId}:workflow:{workflowId}:definition`.
- Include tenant and authorization scope where relevant to prevent cross-tenant leakage. Do not put credentials or sensitive payloads in keys.
- Define serialization format, schema/version migration behavior, maximum value size, and handling for malformed or incompatible values.
- Set explicit TTLs and consider bounded random jitter for hot keys. Treat TTL as a freshness bound, not a substitute for invalidation.

### CQRS decision

- Redis caching by itself does not require CQRS. Keep the current write model unless profiling shows that indexing and cache-aside are insufficient.
- Consider a separate read model only for demonstrated read-query bottlenecks. Before adopting CQRS, specify projection ownership, event delivery/retries, ordering, rebuild/backfill, and acceptable read lag.

### Reliability, security, and rollout

- Configure connection pooling, access control, TLS where applicable, memory limits, eviction policy, and environment-specific Redis settings.
- Add metrics for cache hits/misses, latency, errors, evictions, key cardinality, and database fallbacks; do not log cached payloads.
- Test hit/miss behavior, TTL expiry, invalidation for each mutation, Redis outage fallback, tenant isolation, and serialization changes.
- Roll out behind a feature flag, compare database load and API latency, and retain a quick disable path.

<!-- remmember for cache we are using another redis server that is particual for cache purpose -->
