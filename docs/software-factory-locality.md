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

### Partitioned record storage in PostgreSQL

The first capacity trial includes a layout with two physical tables for one logical `Record`. A fixed set of hash partitions serves many streams. The storage adapter owns both tables. The browser, agents and plugins continue to cite a single record UUID.

```mermaid
flowchart LR
    writer["Append to run 42"] -->|claim record UUID| address["RecordAddress · hash by record ID"]
    writer -->|append at stream position| history["StoredRecord · hash by stream ID"]
    citation["Citation to a report in another stream"] -->|target UUID| address
    address -->|stream ID and record ID| history
```

| Access path | How the adapter uses it |
| --- | --- |
| Append and read a run | In one transaction, advance the stream counter, insert the address and full record, and write outgoing references and any scoped reservations. The history partition enforces unique `(stream_id, position)` and unique `(stream_id, id)`. Reading a run in order selects one history partition. |
| Open a citation | The address partition enforces global uniqueness of the record ID and returns its stream ID. The adapter can now select the history partition for that exact revision and check access. A stream can receive later revisions while the citation keeps its original target. |
| Find citations to an observation | Hash-partition `Reference` by source record ID. An outgoing lookup can select one partition. An incoming lookup by target alone probes each partition's reverse index. |

A composite foreign key from the history row to the directory verifies the ID and stream pair. A deferred foreign key back to the history row requires a corresponding record at commit. Type pins, citation endpoints and reservation owners can reference the global directory ID. This layout adds a narrow row and its indexes per record, and an address lookup when only the ID is known.

On PostgreSQL 18.7 a disposable two-partition check rejected duplicate public IDs, duplicate stream positions, a record in the wrong stream, an address without a record and a dangling citation. A cross-stream citation returned its original report despite a newer revision. Separate lookups by record ID and by stream ID each selected one partition. The check covered key enforcement and routing. [Capacity comparison](software-factory-stack.md#what-would-establish-sufficient-capacity)

### Placing streams on separate database hosts

PostgreSQL supports one writable primary with multiple readable hot standbys. An Orchestra node can run agent work and serve eligible reads on a local standby while sending writes to the primary. Each physical standby copies the whole PostgreSQL cluster served by its upstream and spends CPU and I/O replaying changes. To spread **database write CPU**, assign independent groups of streams to different writable primaries. Project ownership is a candidate grouping because admission, activation and project-scoped reservations often need one transaction. [PostgreSQL 18 streaming replication](https://www.postgresql.org/docs/18/warm-standby.html#STREAMING-REPLICATION) · [Hot standbys](https://www.postgresql.org/docs/18/hot-standby.html)

One candidate placement has two nodes. Each holds the primary for one group and a read replica of the other. The Orchestra storage adapter resolves the owner and chooses the connection.

```mermaid
flowchart LR
    subgraph na["Node A"]
        wa["Orchestra worker A"]
        pa["Primary · group A"]
        rb["Read replica · group B"]
        wa -->|write A| pa
        wa -->|local read B| rb
    end
    subgraph nb["Node B"]
        wb["Orchestra worker B"]
        pb["Primary · group B"]
        ra["Read replica · group A"]
        wb -->|write B| pb
        wb -->|local read A| ra
    end
    pa -.->|stream changes| ra
    pb -.->|stream changes| rb
```

| Request on node B | Where it goes |
| --- | --- |
| Browse an older report owned by A | Check current access with the authority, then read the immutable body from the local A replica. If it has yet to receive the cited revision, read from A's primary. |
| Approve a visit or claim a job owned by A | Send the command to A's writer. Validate the visit, grant and reservation against authoritative state and commit the decision and wakeup there. |
| Read a just-committed timeline entry | Use its owner's primary, or wait until the chosen replica has replayed through the acknowledged write on the same replication timeline. PostgreSQL's optional `remote_apply` waits for configured synchronous standbys and increases commit latency. [Commit visibility](https://www.postgresql.org/docs/18/runtime-config-wal.html#GUC-SYNCHRONOUS-COMMIT) |

With more nodes, putting every group's data on every worker gives each worker a full dataset to store and every write to apply. One standby per primary on a different host keeps two copies of each group. A worker then routes reads for groups it does not hold. A heavily used stream still has one writer. Failover must fence its old primary before rerouting commands. Asynchronous promotion can lose commits that the standby never received. [Standby placement](https://www.postgresql.org/docs/18/warm-standby.html) · [PostgreSQL failover](https://www.postgresql.org/docs/18/warm-standby-failover.html)

**The transaction boundary determines the shard key.** The single-instance trial enforces reciprocal foreign keys between an ID directory partitioned by UUID and history partitioned by stream. Independent PostgreSQL primaries cannot enforce those foreign keys across hosts. Citus offers distributed routing, but foreign keys between distributed tables require colocation and inclusion of the distribution column. For a write-sharding trial, put each group's address directory, records, outgoing references and scoped reservations together. A bare record ID still needs a route to its owner. A cross-group citation needs an explicit validation protocol, and shared reservations need one authoritative owner. The atomic workflow wakeup also needs verification on the chosen deployment. [Citus constraints](https://docs.citusdata.com/en/stable/develop/reference_ddl.html#adding-removing-constraints) · [Citus worker replicas](https://docs.citusdata.com/en/stable/admin_guide/cluster_management.html#worker-node-failures)

**Functional check on PostgreSQL 18.7.** Two independent primaries each streamed to a read-only standby, with all four processes on one VM. With replay paused on A's copy, A committed a new report and revoked a grant in one transaction. Its standby still showed the grant, missed the report and rejected a write. B committed and replicated its own report during the pause. A's standby showed the revocation and report together after replay resumed. This exercised replication visibility. Cross-host CPU capacity, network delay, failover and Orchestra's cross-group write protocol still need a multi-host trial.

A SpacetimeDB database per project is one possible placement. In v2.16.3, its database-wide write lock would make run 43 wait for a write to run 42 in that project. A database per stream would put admission, shared reservations and many citations across database boundaries. [SpacetimeDB locking implementation](https://github.com/clockworklabs/SpacetimeDB/blob/v2.16.3/crates/datastore/src/locking_tx_datastore/datastore.rs#L1054-L1082)

The separate append experiment covers contention within one primary. [Verified append behavior](software-factory-model-reference.md#consistency-at-the-write-boundary)
