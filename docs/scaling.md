# Scaling past one primary

The pilot runs one PostgreSQL primary with no replicas. [The stack](stack.md) describes it. The shell and the agent runner scale independently of the database. This document collects the design and trials for more than one database writer. Citus distributes stream history across writers. Document bytes stay in the object store, and only their manifests move with a stream. The steps below are in the order a deployment takes them. When to take each step is open. [#2](https://github.com/JimLundin/orchestra/issues/2) [Scaling results](verification/README.md#scaling-past-one-primary)

## 1. Key history by stream ID

Use the stable stream UUID as the distribution key for stream history. A stream's append counter, records and outgoing references stay on the same writable shard. A record's address carries its stream UUID, so a citation routes to the shard that holds its target and needs no record directory. [Record address](records.md#record) Many streams share a shard, and one writer can own many shards. Two runs in the same project can append on different writers. Each run still commits its events in order.

The project owns its stream names and release selection. A stream-name record in the project's stream binds a name to a stream. The project's stream therefore serializes every name change in the project on one writer, and the core refuses a name that another stream holds. A hold lives in the stream of the record that holds it, so it commits on that stream's writer and moves with its shard. An external operation that successor runs share is a record in its target's stream, and a run cites it from its own stream in a separate commit. A target stream's ID is `uuidv5(project, capability, target key)`, so the ID follows from the target and the stream has no name binding. No append spans two writers. [Workflow runtime contract](records.md#workflow-runtime-contract)

In the Citus trial, moving shard groups split 512 streams from one project across two writers. The stream's outgoing references followed its history. [Placement measurements](verification/README.md#capacity)

### Migration

The pilot's tables already carry the stream in every key. [Logical schema](model.dbml) Citus needs that of every distributed row, so the migration changes no key and backfills no row. It runs two steps:

1. Drop the foreign keys from a reference's target and from a record's type. A reference's target and a record's type can sit on another shard.
2. Distribute Stream by `id`, Record, Hold, Lease and Outbox by `stream_id` and Reference by `source_stream_id`, all colocated with Stream. Projects are streams, so no table stays outside the distributed ones.

The pilot's keys follow from limits that #57's tests on PostgreSQL 18.4 with Citus 14.2 found:

- Citus refuses a generated column as the distribution column. The stream columns of Reference are plain columns, and storage writes them.
- Every unique constraint must include the distribution column. Every primary key starts with the stream.
- A foreign key between distributed tables needs colocation and the distribution column. The foreign keys that stay within a stream name the stream, and step 1 drops the two that can cross streams. [Constraints across writers](#3-check-constraints-across-writers) check those targets explicitly.
- Colocated tables need the same distribution column type. Every distribution column is a `uuid`.

Step 1 goes through the typed query builder like the rest of storage. Step 2 calls Citus's `create_distributed_table` in handwritten SQL, the one exception that `AGENTS.md` allows. [Database access](../AGENTS.md)

```sql
SELECT create_distributed_table('stream', 'id');
SELECT create_distributed_table('record', 'stream_id', colocate_with => 'stream');
SELECT create_distributed_table('hold', 'stream_id', colocate_with => 'stream');
SELECT create_distributed_table('lease', 'stream_id', colocate_with => 'stream');
SELECT create_distributed_table('outbox', 'stream_id', colocate_with => 'stream');
SELECT create_distributed_table('reference', 'source_stream_id', colocate_with => 'stream');
```

After step 1 the database no longer checks that a reference's target or a record's type exists, and the core checks both at append. Records are never deleted, so a target that existed at append still exists. `Reference.target_stream_id` routes a citation to its target's shard. Storage's code doesn't branch on whether a deployment is sharded. [#87](https://github.com/JimLundin/orchestra/issues/87) tests the migration on a populated Citus 14.2 database and measures how long distributing a populated table blocks writes. [#93](https://github.com/JimLundin/orchestra/issues/93) chose this schema for the pilot. [Citus constraints](https://docs.citusdata.com/en/stable/develop/reference_ddl.html#adding-removing-constraints)

## 2. Add writers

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

## 3. Check constraints across writers

The rules the pilot database enforces must still hold when a cited target belongs to another writer. A Citus foreign key between distributed tables requires colocation and the distribution key. Cross-writer citation integrity and authorization therefore need explicit checks. Outgoing references move with their source stream, so an incoming lookup by target alone may query several writers. The tested approval wrote its decision on the run writer and a wakeup in Absurd's database on the coordinator within the same transaction. That trial predates the outbox and the durable runtime of [#61](https://github.com/JimLundin/orchestra/issues/61), which writes the wakeup in the run's own stream, so a decision and its wakeup commit on one writer. [Decision and wakeup](verification/README.md#pilot-on-one-primary) Queue delay and reverse-citation reads across shards are part of capacity qualification. [Consistency at the write boundary](records.md#consistency-at-the-write-boundary) · [Citus constraints](https://docs.citusdata.com/en/stable/develop/reference_ddl.html#adding-removing-constraints) · [Approval fixture](verification/approval-shard-move-trial.zip)

## 4. Deploy and recover the cluster

Citus routes each stream to its current owner. Which operator or service runs Citus waits for the roadmap. StackGres's sharded cluster ran the trials. Azure elastic clusters are the managed candidate. They allow one database, which ruled them out while Absurd needed its own, and [#61](https://github.com/JimLundin/orchestra/issues/61) removed that need. [#2](https://github.com/JimLundin/orchestra/issues/2) · [#16](https://github.com/JimLundin/orchestra/issues/16)

Archive base backups and the write-ahead log for the coordinator and its writers. Restore the groups to one coordinated recovery point so a decision, its citation and its wakeup agree. Before returning protected material from a restore, reconcile revocations against current authority. The tested recovery ran on StackGres, with fresh database volumes and a surviving archive on one physical host. [Restore observations](verification/stackgres-restore-trial.json)

## Remaining capacity check

The trials so far ran one and two writers on a single VM. The remaining check compares 1, 2 and 4 same-sized writer hosts at the same durability level. [Writer measurements and the remaining check](verification/README.md#capacity)
