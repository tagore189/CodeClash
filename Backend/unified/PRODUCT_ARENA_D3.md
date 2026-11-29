# Product Arena D3 Operations

## MongoDB topology

Product Arena evaluation creation uses MongoDB transactions. Production and any environment that creates evaluations must use a replica set or `mongos`; standalone MongoDB deployments are not supported for evaluation writes. The application fails closed and does not add a non-transactional fallback.

Local development may use standalone MongoDB only for components that do not create or finalize transactional Product Arena records. Production Atlas deployments must provide replica-set or `mongos` transaction support.

## Evaluation worker

The unified server starts a bounded in-process evaluation worker after Product Arena indexes are created. It uses database job leases, so multiple application instances cannot claim the same job through the existing atomic predicates.

The worker is process-local for scheduling and concurrency, while MongoDB leases provide distributed job coordination. For large deployments, running dedicated application instances as workers requires additional operational controls.

Configured variables:

- `PRODUCT_ARENA_WORKER_POLL_INTERVAL_MS`
- `PRODUCT_ARENA_WORKER_CONCURRENCY`
- `PRODUCT_ARENA_WORKER_LEASE_MS`
- `PRODUCT_ARENA_AI_MAX_EVALUATION_REQUESTS_PER_HOUR`
- `PRODUCT_ARENA_AI_MAX_RESPONSE_BYTES`
