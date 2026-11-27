# Data locality in the software factory

Give each project and each stream a stable address and one logical writer for the data it owns. One candidate placement groups a project's streams in one transactional store. Connectors and workflow workers can use those streams from different nodes. One process can host many stream writers, and an idle stream needs only its durable data. A stream can move to another host while its address and citations stay valid. [Independent compute and a shared log](software-factory-application-model.md#independent-compute-and-a-shared-log)

## What projects and streams own

| Address | Authoritative data | When it participates |
| --- | --- | --- |
| Project **Delivery** | Names of streams in Delivery, the current activation and the admission choice that pins a release for a new run. Workflow revisions themselves live in named definition streams. | Creating or resolving a named stream, activating a release or admitting a run. |
| Stream **runs/42** | Its last committed position, records, outgoing references and reservations scoped to this stream. | Appending results, deciding a visit or reading this run's history. |
| Stream **evidence/build-8** | Its source observations and interpretations. | Ingesting evidence or resolving an authorized citation to an exact record. |

A project is a configuration scope. Engineering, Security and Operations can all act in Delivery's run 42 under their respective grants. Storing an evidence stream alongside a run does not give the run's readers permission to open its sources. [Factory model and field guide](software-factory-model-reference.md#field-guide)

## One run with three workers

```text
Delivery project    ── admit with release revision 3 ──► runs/42

Engineering worker  ── test result ──────┐
Security worker     ── review result ────┼─────────────► runs/42
Operations worker   ── rollout result ───┘                counter + records
                                                         │
                                                         └── cites ──► evidence/build-8
```

After admission, each worker can address run 42 directly. The project node stays off the append path. A worker runs its check or calls its provider outside the write transaction. The stream writer validates the request, advances its counter and commits the result with any local references or reservations. Other streams can write independently. A single hot stream still orders its commits. Its writer can batch ready results to reduce the number of commits. [Same-stream contention comparison](research/spacetimedb.md#many-processes-appending-to-one-stream)

In the first PostgreSQL deployment, adding a worker node gives other ready runs somewhere to execute. Rows that track waits and work claims stay in the shared database. If a runner loses its claim and another takes over, the write boundary must reject a result from the expired attempt. Each node gets a bounded share of the database connection budget. An agent can wait for a model or an employee without occupying a database connection. [Backend capacity trial](software-factory-stack.md#what-would-establish-sufficient-capacity)

## Where a write must agree with another owner

A reservation belongs where its uniqueness rule applies. For example, two successor runs might both request publication of build 8 to production. If each run reserves that publication locally, both could succeed. Use one shared publication stream in Delivery. It commits the reservation and the operation record together and returns the operation ID to both runs for matching requests. The provider receipt establishes the external outcome.

When the affected streams share a database, an operation that requires an atomic write across them can use one transaction. Before placing them in separate stores, define how that operation recovers. For publication, a run can persist an intent, send it to the publication stream with a stable request key and record the returned operation ID. If the response is lost, the run asks again with the same key. For admission, the project must persist the release selected for that run so a retry after a new activation still returns the original selection.

**Placement option.** Route by logical ID. Co-location by project lets workers on several nodes use one transactional store. In the PostgreSQL candidate, the stream counter row already serializes appends. Physical partitioning is a later decision. With separate stores, a bare record ID needs a directory that resolves its home stream, or the reference can carry the stream ID alongside the record ID. Cross-owner writes also need the recovery protocol above. Moving a live writer also requires the store to reject writes from the former owner once the new one takes over. A global search index can be rebuilt from owner histories, while the owners retain the authoritative records.

A SpacetimeDB database per project is one possible placement. In v2.16.3, its database-wide write lock would make run 43 wait for a write to run 42 in that project. A database per stream would put admission, shared reservations and many citations across database boundaries. [SpacetimeDB locking implementation](https://github.com/clockworklabs/SpacetimeDB/blob/v2.16.3/crates/datastore/src/locking_tx_datastore/datastore.rs#L1054-L1082)

This placement is a design proposal. The existing PostgreSQL experiment verified per-stream serialization and independent appends in one database. Distributed admission, owner failover and cross-store recovery remain untested. [Verified append behavior](software-factory-model-reference.md#consistency-at-the-write-boundary)
