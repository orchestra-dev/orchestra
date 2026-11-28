# Scaling past one primary

The pilot runs one PostgreSQL primary with no replicas. [The stack](stack.md) describes it. The shell and the agent runner scale independently of the database. This document collects the design and trials for more than one database writer. Citus distributes stream history across writers, StackGres manages the PostgreSQL groups and K3s schedules the pods. The steps below are in the order a deployment takes them. When to take each step is open. [#12](https://github.com/JimLundin/orchestra/issues/12) [Scaling results](verification/README.md#scaling-past-one-primary)

## 1. Key history by stream ID

Use the stable stream UUID as the distribution key for stream history. A stream's append counter, records and outgoing references stay on the same writable shard. Many streams share a shard, and one writer can own many shards. Two runs in the same project can append on different writers. Each run still commits its events in order.

The project owns its stream names and release selection. A shared reservation has one owner wherever the participating runs execute. Which writer owns it is open. [#8](https://github.com/JimLundin/orchestra/issues/8)

In the Citus trial, moving shard groups split 512 streams from one project across two writers. The stream's outgoing references followed its history. [Placement measurements](verification/README.md#capacity)

## 2. Look up a record's stream

The public contract accepts a bare record UUID. Once history is distributed by stream, a read has to find the stream first. A second writer therefore needs a record directory, a lookup table keyed by record UUID that resolves the stream. Appending writes the directory row in the same transaction as the history. A bare-UUID read first looks up the stream. The same citation survives a shard move.

The directory distributes by record UUID, independently of the history, so a directory write may reach a second writer. A citation that carries the stream UUID with the record UUID needs no directory, at the cost of wider citation indexes. The benchmark has not isolated the cost of the directory write. The public record address is open. [#13](https://github.com/JimLundin/orchestra/issues/13) [Record and index sizes](verification/README.md#record-and-reference-growth)

## 3. Add writers

Each stream has one writable owner. Its counter, records and outgoing references share a Citus shard group. A writer can own many groups, and streams from a busy project can run on different writers. To give an added writer existing work, move or split selected shards. A single stream still serializes its ordered appends.

```mermaid
flowchart TD
    app["Browser, agent or plugin"] --> shell["Shell and storage provider"]
    shell --> coordinator["Citus coordinator"]
    coordinator -->|run stream| run["Writer A · decision and citations"]
    coordinator -->|evidence stream| source["Writer B · exact report revision"]
    source -.->|replicate B's shards| replica["Optional standby for B"]
```

When an approval on writer A cites a report on writer B, the shell loads the exact revision from B through the coordinator, and the core checks current access. Writer A stores the citation. A cross-writer read requires no local copy of B's history. A standby replays one primary's changes for failover or eligible reads. Choose the number of standbys separately for each writer and protect the coordinator according to the required availability. A lagging replica cannot establish a current grant. [Cross-writer read and restore results](verification/README.md#scaling-past-one-primary) · [Citus worker recovery](https://docs.citusdata.com/en/stable/admin_guide/cluster_management.html#worker-node-failures)

## 4. Check constraints across writers

The rules the pilot database enforces must still hold when a target or a shared reservation belongs to another writer. A Citus foreign key between distributed tables requires colocation and the distribution key. Cross-writer citation integrity and authorization therefore need explicit checks. Outgoing references move with their source stream, so an incoming lookup by target alone may query several writers. The tested approval writes its decision on the run writer and its Absurd wakeup on the coordinator within the same transaction. That trial predates the outbox. [Decision and wakeup](verification/README.md#pilot-on-one-primary) Queue delay and reverse-citation reads across shards are part of capacity qualification. [Consistency at the write boundary](records.md#consistency-at-the-write-boundary) · [Citus constraints](https://docs.citusdata.com/en/stable/develop/reference_ddl.html#adding-removing-constraints) · [Approval fixture](verification/approval-shard-move-trial.zip)

## 5. Move document bytes with their stream

For bytes that must move with a Citus stream, the verified layout uses ordered PostgreSQL `bytea` chunks keyed by stream, artifact and ordinal. The chunks commit like any document store object. [Document store commit](records.md#document-store-commit) Packaging `pgs3` on StackGres and moving its own objects with a shard still need qualification. [Document trials](verification/README.md#scaling-past-one-primary) Where the bytes live at scale is open. [#14](https://github.com/JimLundin/orchestra/issues/14)

## 6. Deploy and recover the cluster

K3s schedules the application and database pods on self-hosted machines. StackGres manages the PostgreSQL groups, and Citus routes each stream to its current owner.

StackGres archives base backups and the write-ahead log for the coordinator and its writers. Restore the groups to one coordinated recovery point so a decision, its citation and its wakeup agree. Before returning protected material from a restore, reconcile revocations against current authority. The tested recovery used fresh database volumes and a surviving archive on one physical host. [Restore observations](verification/stackgres-restore-trial.json)

## Remaining capacity check

The trials so far ran one and two writers on a single VM. The remaining check compares 1, 2 and 4 same-sized writer hosts at the same durability level. [Writer measurements and the remaining check](verification/README.md#capacity)
