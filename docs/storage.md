# PostgreSQL storage

## Writer ownership

Each stream has one writable owner. Its counter, records and outgoing references can share a Citus shard group. A writer can own many groups, and streams from a busy project can run on different writers. To give an added writer existing work, move or split selected shards. A single stream still serializes its ordered appends. [Stream placement decision](adr/0004-distribute-stream-history-by-stream-id.md)

```mermaid
flowchart TD
    app["Browser, agent or plugin"] --> core["Orchestra contract and typed storage adapter"]
    core --> router["Citus coordinator"]
    router -->|run stream| run["Writer A · decision and citations"]
    router -->|evidence stream| source["Writer B · exact report revision"]
    source -.->|replicate B's shards| replica["Optional standby for B"]
```

When an approval on A cites a report on B, the core checks current access and requests the exact revision from its owner through the coordinator. A stores the citation. A cross-writer read requires no local copy of B's history. A standby replays one primary's changes for failover or eligible reads. Choose the number of standbys separately for each writer and protect the coordinator according to the required availability. A lagging replica cannot establish a current grant. [Cross-writer read and restore results](verification/README.md) · [Citus worker recovery](https://docs.citusdata.com/en/stable/admin_guide/cluster_management.html#worker-node-failures)

## Record addresses and transactions

The public contract accepts a record UUID. The pilot primary also enforces a unique position within each stream. In the distributed trial a narrow directory, keyed by record UUID, resolves the stream. History uses the stream UUID as its distribution key. Appending advances the stream counter and writes the history, address, outgoing references and applicable reservations in one transaction. A bare-UUID read first looks up the stream. The same citation survives a shard move.

A directory write may reach a second writer. The next addressing trial carries the stream and record UUIDs together. A known stream can save a directory read today. Eliminating the directory write for new records would make the pair their public identity, widen citation indexes and require continued support for old UUID-only links. The current benchmark has not isolated that cost. [Record and index sizes](verification/README.md#record-and-reference-growth)

A reservation belongs to the stream that owns the uniqueness rule. Two runs requesting the same external publication use one shared operation owner. The adapter must verify the intended operation on retry. A Citus foreign key between distributed tables requires colocation and the distribution key. Cross-writer citation integrity and authorization therefore need explicit checks. The tested approval writes its decision on the run writer and its Absurd wakeup on the coordinator within the same transaction. Queue delay and reverse-citation reads across shards are part of capacity qualification. [Citus constraints](https://docs.citusdata.com/en/stable/develop/reference_ddl.html#adding-removing-constraints) · [Approval fixture](verification/approval-shard-move-trial.zip)

## Documents and binary evidence

A document stream holds a record per immutable revision. Its manifest names the exact byte version, media type, length and SHA-256 digest. An authorized reader can cite that record or a page or byte range within it. Every download, range request and search snippet uses the current source-access policy. A newer upload gets a new revision.

The single-primary extension trial uses `pgs3`. The adapter can commit an object version and its revision together. Retain every cited object version. For bytes that must move with a Citus stream, the verified layout uses ordered PostgreSQL `bytea` chunks keyed by stream, artifact and ordinal. Stage the chunks privately, verify length and digest, then publish the manifest. Packaging the extension on StackGres, moving its own objects with a shard and bounded memory during downloads remain open. [Extension limits](https://github.com/pgsty/pgs3/blob/v0.1.2/docs/known-limitations.md) · [Binary trials](verification/README.md)

## Recovery

StackGres archives base backups and WAL for the coordinator and its writers. Restore the groups to one coordinated recovery point so a decision, its citation and its wakeup agree. Before returning protected material from a restore, reconcile revocations against current authority. A restored grant may predate a revocation. The tested recovery used fresh database volumes and a surviving archive on one physical host. [Restore observations](verification/stackgres-restore-trial.json) · [Writer measurements](verification/README.md#capacity)
