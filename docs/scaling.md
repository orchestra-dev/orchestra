# Scaling past one primary

The pilot runs one PostgreSQL primary with no replicas. [The stack](stack.md) describes it. The shell and the agent runner scale independently of the database. This document collects the design and trials for more than one database writer. Citus distributes stream history across writers. Document bytes stay in the object store, and only their manifests move with a stream. The steps below are in the order a deployment takes them. When to take each step is open. [#2](https://github.com/JimLundin/orchestra/issues/2) [Scaling results](verification/README.md#scaling-past-one-primary)

## 1. Key history by stream ID

Use the stable stream UUID as the distribution key for stream history. A stream's append counter, records and outgoing references stay on the same writable shard. A record's address carries its stream UUID, so a citation routes to the shard that holds its target and needs no record directory. [Record address](records.md#record) Many streams share a shard, and one writer can own many shards. Two runs in the same project can append on different writers. Each run still commits its events in order.

The project owns its stream names and release selection. A stream-name record in the project's stream binds a name to a stream. The project's stream therefore serializes every name change in the project on one writer, and the core refuses a name that another stream holds. A hold lives in the stream of the record that holds it, so it commits on that stream's writer and moves with its shard. An external operation that successor runs share is a record in its target's stream, and a run cites it from its own stream in a separate commit. A target stream's ID is `uuidv5(project, capability, target key)`, so the ID follows from the target and the stream has no name binding. No append spans two writers. [Workflow runtime contract](records.md#workflow-runtime-contract)

In the Citus trial, moving shard groups split 512 streams from one project across two writers. The stream's outgoing references followed its history. [Placement measurements](verification/README.md#capacity)

### Migration

Whether the pilot runs this schema from its first migration, runs single-node Citus, or migrates later as described here is open. [#93](https://github.com/JimLundin/orchestra/issues/93) On one primary, a record is found by its ID, and only Record and Hold name a stream. Citus needs every distributed row to carry its stream, so the migration runs five steps:

1. Add `source_stream_id` and `target_stream_id` to Reference.
2. Backfill both columns from Record, joining `source_id` and `target_id` to `Record.id`.
3. Put the distribution column in every key. Record's primary key becomes `(stream_id, id)`, and Reference's becomes `(source_stream_id, source_id, relation, ordinal)`. The foreign keys that stay within a stream name the stream too. Reference's `(source_stream_id, source_id)` and Hold's `(stream_id, record_id)` both point at Record's `(stream_id, id)`.
4. Drop the foreign keys from `Reference.target_id` and `Record.type_id`. A reference's target and a record's type can sit on another shard.
5. Distribute Stream by `id`, Record and Hold by `stream_id` and Reference by `source_stream_id`, all colocated with Stream. Projects are streams, so no table stays outside the distributed ones.

Each step follows from a limit that #57's tests on PostgreSQL 18.4 with Citus 14.2 found:

- Citus refuses a generated column as the distribution column. Steps 1 and 2 therefore add plain columns, and storage writes them.
- Every unique constraint must include the distribution column. Step 3 adds it to the primary keys.
- A foreign key between distributed tables needs colocation and the distribution column. Step 3 adds the stream to the foreign keys that stay on one shard, and step 4 drops the ones that can cross shards. [Constraints across writers](#3-check-constraints-across-writers) check those targets explicitly.
- Colocated tables need the same distribution column type. Every distribution column in step 5 is a `uuid`.

Steps 1 to 4 go through the typed query builder like the rest of storage. Step 5 calls Citus's `create_distributed_table` in handwritten SQL, the one exception that `AGENTS.md` allows. [Database access](../AGENTS.md)

```sql
SELECT create_distributed_table('stream', 'id');
SELECT create_distributed_table('record', 'stream_id', colocate_with => 'stream');
SELECT create_distributed_table('hold', 'stream_id', colocate_with => 'stream');
SELECT create_distributed_table('reference', 'source_stream_id', colocate_with => 'stream');
```

After the migration the schema is:

```dbml
Table Stream    { id uuid [pk, note: 'distribution column']  last_position bigint [not null, default: 0] }
Table Record    { stream_id uuid [not null, ref: > Stream.id, note: 'distribution column']  id uuid [not null]  position bigint [not null]  type_id uuid [not null]
                  recorded_at timestamptz [not null]  state_key text  value jsonb [not null]
                  indexes { (stream_id, id) [pk]  (stream_id, position) [unique]  (stream_id, state_key, `position desc`) } }
Table Reference { source_stream_id uuid [not null, note: 'distribution column']  source_id uuid [not null]  relation text [not null]  ordinal int [not null]
                  target_stream_id uuid [not null]  target_id uuid [not null]
                  indexes { (source_stream_id, source_id, relation, ordinal) [pk]  (target_id, relation) } }
Table Hold      { stream_id uuid [not null, ref: > Stream.id, note: 'distribution column']  namespace text [not null]  value text [not null]  record_id uuid [not null]
                  indexes { (stream_id, namespace, value) [pk] } }
Ref: Reference.(source_stream_id, source_id) > Record.(stream_id, id)
Ref: Hold.(stream_id, record_id) > Record.(stream_id, id)
```

Hold's foreign key now names the stream, so the database also refuses a hold whose record is in another stream. `Reference.target_stream_id` routes a citation to its target's shard. Storage writes the stream columns of Reference whenever they exist, so its code doesn't branch on whether a deployment is sharded. [#87](https://github.com/JimLundin/orchestra/issues/87) tests the migration on a populated Citus 14.2 database. [Citus constraints](https://docs.citusdata.com/en/stable/develop/reference_ddl.html#adding-removing-constraints)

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
