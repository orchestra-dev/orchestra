# Data locality in the software factory

Give each project and each stream a stable address and one logical writer for the data it owns. One candidate placement groups a project's streams in one transactional store. Workflows in that project still need independent admission and execution budgets. One process can host many owners, and an idle stream needs only its durable data. Keep placement separate from identity so a stream can later move to a different host without changing its citations or the address its workers use. [Application model and isolation requirement](software-factory-application-model.md#isolation-between-workflows)

## What each node owns

| Address | Authoritative data | When it participates |
| --- | --- | --- |
| Project **Delivery** | Names of streams in Delivery, the current activation and the admission choice that pins a release for a new run. Workflow revisions themselves live in named definition streams. | Creating or resolving a named stream, activating a release or admitting a run. |
| Stream **runs/42** | Its last committed position, records, outgoing references and reservations scoped to this stream. | Appending results, deciding a visit or reading this run's history. |
| Stream **evidence/build-8** | Its source observations and interpretations. | Ingesting evidence or resolving an authorized citation to an exact record. |

A project is a configuration scope. Engineering, Security and Operations can all act in Delivery's run 42 under their respective grants. Storing an evidence stream alongside a run does not give the run's readers permission to open its sources. [Factory model and field guide](https://github.com/JimLundin/home/blob/5ed6b50908d9a46f96bd59a5396a723b30cb78c8/docs/software-factory-model-reference.md#field-guide)

## One run with three workers

```text
Delivery project    ── admit with release revision 3 ──► runs/42

Engineering worker  ── test result ──────┐
Security worker     ── review result ────┼─────────────► runs/42
Operations worker   ── rollout result ───┘                counter + records
                                                         │
                                                         └── cites ──► evidence/build-8
```

After admission, each worker can address run 42 directly. The project node stays off the append path. A worker runs its check or calls its provider outside the write transaction. The stream writer validates the request, advances its counter and commits the result with any local references or reservations. Other streams can write independently. A single hot stream still orders its commits. Its writer can batch ready results to reduce the number of commits. [Same-stream contention comparison](https://github.com/JimLundin/home/blob/5ed6b50908d9a46f96bd59a5396a723b30cb78c8/docs/research/spacetimedb.md#many-processes-appending-to-one-stream)

## Where a write must agree with another owner

A reservation belongs where its uniqueness rule applies. For example, two successor runs might both request publication of build 8 to production. If each run reserves that publication locally, both could succeed. Use one shared publication stream in Delivery. It commits the reservation and the operation record together and returns the operation ID to both runs for matching requests. The provider receipt establishes the external outcome.

When the affected streams share a database, an operation that requires an atomic write across them can use one transaction. Before placing them in separate stores, define how that operation recovers. For publication, a run can persist an intent, send it to the publication stream with a stable request key and record the returned operation ID. If the response is lost, the run asks again with the same key. For admission, the project must persist the release selected for that run so a retry after a new activation still returns the original selection.

**Placement option.** Route by logical ID. Co-location by project is one layout to evaluate against the workflow isolation requirement. In the PostgreSQL candidate, the stream counter row already serializes appends, so this first layout can run in one application with one database. Physical partitioning is a later decision. With separate stores, a bare record ID needs a directory that resolves its home stream, or the reference can carry the stream ID alongside the record ID. Cross-owner writes also need the recovery protocol above. Moving a live writer also requires the store to reject writes from the former owner once the new one takes over. A global search index can be rebuilt from owner histories, while the owners retain the authoritative records.

A SpacetimeDB database per project is one possible placement. In v2.16.3, its database-wide write lock would make run 43 wait for a write to run 42 in that project. A database per stream would put admission, shared reservations and many citations across database boundaries. [SpacetimeDB locking implementation](https://github.com/clockworklabs/SpacetimeDB/blob/v2.16.3/crates/datastore/src/locking_tx_datastore/datastore.rs#L1054-L1082)

This placement is a design proposal. The existing PostgreSQL experiment verified per-stream serialization and independent appends in one database. Distributed admission, owner failover and cross-store recovery remain untested. [Verified append behavior](https://github.com/JimLundin/home/blob/2292539ffe8093809b5625a284011c7e58e49af9/docs/software-factory-model-reference.md#consistency-at-the-write-boundary)
