# Data locality in the software factory

A project gives its streams a shared namespace. Each stream's UUID determines where its history is written. Delivery's release run and security review can write on different hosts, and workers on either host can address both runs. Each stream keeps its identity when its shard moves. [Stream placement decision](adr/0004-distribute-stream-history-by-stream-id.md)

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

### What could replace a bare record UUID?

The stream UUID tells Citus which writer owns a history. An independently generated record UUID identifies an exact entry, but carries no stream information. This is why the distributed design writes a directory row on every append. UUIDv7 adds a timestamp. It still leaves the stream unknown. [Current record keys](software-factory-model.dbml) · [UUIDv7 layout](https://www.rfc-editor.org/rfc/rfc9562.html#section-5.7)

```mermaid
flowchart LR
    bare["Record UUID"] -->|look up stream| directory["RecordAddress"]
    directory -->|stream and record UUIDs| owner["Current stream writer"]
    pair["Citation carrying both UUIDs"] --> owner
    owner -->|check current access| result["Exact tool result"]
```

| What the citation carries | When the caller can know it | Storage and routing trade-off |
| --- | --- | --- |
| Record UUID | Before append | Today's public contract. In the distributed design, the UUID directory guarantees uniqueness and locates the stream. Including a known stream UUID in a read can skip that lookup. It saves no directory writes. |
| Stream UUID and record UUID | Before append, once the stream is known | First candidate to test without a directory. Make the **pair** the public identity for new records. The stream writer enforces uniqueness of the pair and separately enforces stream position. Two streams could use the same record UUID and their full citations would still differ. A target reference uses 32 bytes of key fields versus 16 for a UUID, before row and index overhead. |
| Stream UUID and position | The writer assigns the position during append and returns it after commit | The model already enforces this pair. Its key fields use 24 bytes. KurrentDB's client similarly reads from a stream at a specified revision. An agent can send a stable request key before append and recover the assigned citation on retry. A restore that loses an acknowledged suffix could reuse a position. Continuing the recovered stream would require a new identity for the divergent history or a means to detect a mismatched record. [KurrentDB read API](https://github.com/kurrent-io/KurrentDB-Client-Dotnet/blob/bb00b9cfc0a6e5b289fc923801466dd9335b5468/src/KurrentDB.Client/Streams/KurrentDBClient.Read.cs#L241-L247) · [Orchestra restore trial](software-factory-postgres.md#restoring-an-approval-across-writers) |

For example, a tool result commits at position 7. An approval cites the result using its stream and record UUIDs. The stream later moves to another writer and receives a new result at position 8. The core uses the stream UUID to reach its current owner, fetches the originally cited record, and checks the reviewer's current grant. For a lost append reply, the writer uses the request's reservation and checks that the retried content agrees before returning the original citation. A citation names evidence. The request key identifies the operation to retry.

A single compact ID is possible with a different allocation scheme. For example, UUIDv8 could hold a shorter, uniquely allocated stream number and a local record number. That requires allocating stream numbers, defining the bit layout and routing by that same stable key after shard moves and splits. UUIDv8 has 122 application-defined bits. A full stream UUID and 64-bit position cannot fit into that space losslessly. [UUIDv8 layout](https://www.rfc-editor.org/rfc/rfc9562.html#section-5.8) · [TAO's logical shard IDs](https://www.usenix.org/system/files/conference/atc13/atc13-bronson.pdf#page=4)

**Trial choice.** Accept a known stream alongside the existing record UUID for routed reads. Compare the current directory-backed append with a pair-only append using the same evidence, retry and access rules. Measure the extra reference-index bytes as well as append throughput. Adopting the pair publicly would change type pins, citation endpoints, reservation targets and API/MCP schemas. Existing bare-UUID links would need their directory mappings for as long as callers can open them. Cross-stream evidence validation and shared reservations can still reach another writer. [Current storage contract](adr/0004-distribute-stream-history-by-stream-id.md) · [Writer benchmark](research/storage-architecture-trials.md#can-we-add-same-sized-writers)

### Placing streams on separate database hosts

A logical partition has one writable owner. One worker can own many partitions. For the multi-host trial, the typed storage adapter addresses the Citus coordinator. Citus uses the stream key to route writes. To give another host write work, add a worker and move or split a shard. Moving a shard changes which writer owns the streams in that range. Splitting a range can place streams from the same project on different writers. [Observed shard move and split](software-factory-postgres.md#adding-a-writer)

Read replicas are optional. This example uses two independently routed PostgreSQL groups to show how local reads and failover can work. Each standby copies all the shards of its upstream worker. [PostgreSQL streaming replication](https://www.postgresql.org/docs/18/warm-standby.html#STREAMING-REPLICATION) · [Hot standbys](https://www.postgresql.org/docs/18/hot-standby.html)

```mermaid
flowchart LR
    subgraph na["Node A"]
        wa["Storage adapter on node A"]
        pa["Primary · group A"]
        rb["Read replica · group B"]
        wa -->|write A| pa
        wa -->|local read B| rb
    end
    subgraph nb["Node B"]
        wb["Storage adapter on node B"]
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

**Cross-shard constraints.** The single-instance trial enforces reciprocal foreign keys between an ID directory partitioned by UUID and history partitioned by stream. Independent PostgreSQL primaries cannot enforce those foreign keys across hosts. Citus offers distributed routing, but foreign keys between distributed tables require colocation and inclusion of the distribution column. Colocate a stream's counter and history by stream ID. A lookup by bare record UUID still needs a route to the owning stream. The typed approval fixture resolved an exact cross-shard citation through the UUID directory, checked current source access and committed the workflow wakeup on the decision's transaction connection. Shared reservations still need one authoritative owner. [Live shard move](software-factory-postgres.md#approval-during-a-live-shard-move) · [Citus constraints](https://docs.citusdata.com/en/stable/develop/reference_ddl.html#adding-removing-constraints) · [Citus worker replicas](https://docs.citusdata.com/en/stable/admin_guide/cluster_management.html#worker-node-failures)

**Functional check on PostgreSQL 18.7.** Two independent primaries each streamed to a read-only standby, with all four processes on one VM. With replay paused on A's copy, A committed a new report and revoked a grant in one transaction. Its standby still showed the grant, missed the report and rejected a write. B committed and replicated its own report during the pause. A's standby showed the revocation and report together after replay resumed. This exercised replication visibility. Capacity on separate machines, failover and reservations shared across writers still need a multi-host trial.

A SpacetimeDB database per project is one possible placement. In v2.16.3, its database-wide write lock would make run 43 wait for a write to run 42 in that project. A database per stream would put admission, shared reservations and many citations across database boundaries. [SpacetimeDB locking implementation](https://github.com/clockworklabs/SpacetimeDB/blob/v2.16.3/crates/datastore/src/locking_tx_datastore/datastore.rs#L1054-L1082)

The separate append experiment covers contention within one primary. [Verified append behavior](software-factory-model-reference.md#consistency-at-the-write-boundary)
