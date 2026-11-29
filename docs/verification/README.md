# Verification of the Orchestra design

The pilot runs one PostgreSQL primary, and the pilot section covers the trials it relies on. The scaling section covers the trials with more than one writer, which [Scaling past one primary](../scaling.md) relies on. The raw captures stay beside this file.

## Pilot on one primary

| Property               | Observed in the fixture                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent session recovery | A replacement LangGraph.js process resumed the same PostgreSQL-backed thread after a clean interrupt. An independent reader recovered five messages and four checkpoints after both processes exited. Recovery of a tool side effect across a hard crash and enforcement of live grants still need an end-to-end test. [PostgreSQL saver used in the trial](https://github.com/langchain-ai/langgraphjs/blob/e58f0c6d21882af337bf4b7a652208e5c619b705/libs/checkpoint-postgres/src/index.ts#L696-L830)                                                                      |
| Decision and wakeup    | Rolling back the approval left the visit open and the Absurd worker asleep. After commit and a lost HTTP reply, a retry through a second API process recovered the original decision. The Absurd worker resumed with that same ID. The trial ran in the fixture of the [scaling section](#scaling-past-one-primary), and the pilot relies only on its rollback and retry. [#24](https://github.com/JimLundin/orchestra/issues/24) re-verifies the decision and wakeup through the outbox on one primary. [Fixture and captured observations](approval-shard-move-trial.zip) |
| Documents in `pgs3`    | On one primary, a typed document store provider committed a `pgs3` object version and its revision together. Rollback removed the unpublished version. A physical backup restored the object and digest. That trial used a transaction shared with storage, which the [document store commit](../records.md#document-store-commit) no longer relies on. `pgs3` has since left the stack for an object store. [#14](https://github.com/JimLundin/orchestra/issues/14) [PostgreSQL observations](postgres-observations.json)                                                  |

### Load on one primary

Three runs on one VM sent HTTP traffic to an API in front of one PostgreSQL 18 primary. Each run spread 6,000 appends of 8 KiB over 50 streams and uploaded 60 documents of 4 MiB. Each wave also made five approvals and opened five citations. Approval took a median 11 to 12 ms and opening a citation 6 to 17 ms. The 99th-percentile approval time (p99) reached 497 ms in one run's binary phase and stayed under 56 ms in the best one. The database and the HTTP clients shared the VM's CPU and disk. [Single-primary HTTP trials](postgres-observations.json)

## Scaling past one primary

| Property                           | Observed in the fixture                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Shard moves and cross-writer reads | A run shard moved between Citus writers. An authorized read still returned the original report on the evidence writer after a newer revision appeared. Both APIs denied the read after revocation. The coordinator and two writers ran in separate guests on one physical VM. [Fixture and captured observations](approval-shard-move-trial.zip) |
| Coordinated restore                | StackGres restored the coordinator and both writers onto fresh volumes at one recovery point. The cited revision, pending wakeup and revocation captured before the cut survived. The test ran on one K3s host with a surviving backup archive. [Restore observations](stackgres-restore-trial.json)                                             |
| `bytea` chunks after a shard move  | In a Citus trial, 25 colocated `bytea` chunks followed a shard move and reassembled to the original digest. The chunks are the fallback provider for a target with no object store. [PostgreSQL observations](postgres-observations.json)                                                                                                        |

### Record and reference growth

One project held 512 streams with 64 records each, two outgoing references per record and a reservation per eight records. Each column counts disk space including indexes and TOAST. The two physical record tables implement one logical entity. The trial's record directory, `RecordAddress`, resolved a bare record UUID to its stream. The design dropped it once a record's address became its stream UUID and record UUID. [#13](https://github.com/JimLundin/orchestra/issues/13) Document bytes, the write-ahead log, backups and standbys are additional costs. [Raw table and placement measurements](record-growth-observations.json)

| Physical table                       |                       Rows |  96-byte body |    2 KiB body |
| ------------------------------------ | -------------------------: | ------------: | ------------: |
| `StoredRecord` (history and payload) |                     32,768 |     11.33 MiB |     95.27 MiB |
| `RecordAddress` (record directory)   |                     32,768 |      3.34 MiB |      3.34 MiB |
| **Logical `Record` subtotal**        | **32,768 logical records** | **14.66 MiB** | **98.60 MiB** |
| `Reference`                          |                     65,536 |     13.71 MiB |     13.71 MiB |
| `Reservation`                        |                      4,096 |      0.91 MiB |      0.91 MiB |
| `Stream`                             |                        512 |      0.25 MiB |      0.25 MiB |

With 32,768 records across 512 streams in one project, registering a second Citus writer left existing rows on the first. Rebalancing placed 16,896 history rows on A and 15,872 on B. The stream counter and outgoing references followed their history. The record directory redistributed independently.

### Capacity

The workload scenarios vary admissions and peak tool activity independently. The sample mix of delivery, investigation, scoring and onboarding creates 4.3 new streams per admission. An active session makes one call every five seconds and appends a call and a result. One in ten runs uploads a 4 MiB document revision. The spreadsheet lets each assumption vary. [Workload worksheet](stream-workload-estimate.xlsx)

| Workflow runs per day | New streams per day | Sessions actively calling tools at peak | Call and result records per second at peak | New document payload per day |
| --------------------: | ------------------: | --------------------------------------: | -----------------------------------------: | ---------------------------: |
|                 1,000 |               4,300 |                                     100 |                                         40 |                     0.39 GiB |
|                10,000 |              43,000 |                                   1,000 |                                        400 |                     3.91 GiB |
|               100,000 |             430,000 |                                  10,000 |                                      4,000 |                    39.06 GiB |
|             1,000,000 |           4,300,000 |                                 100,000 |                                     40,000 |                   390.63 GiB |

For the append comparison, 16 clients each wrote a record, its record directory row, two references and a reservation in one transaction, including the stream counter update. Each writer had its own CPU allocation on the same VM and disk. Across six short samples per topology, one writer handled a median 742 appends/s and two handled 613. The benchmark excluded application authorization and workflow wakeups. [Per-sample observations](record-growth-observations.json)

The remaining capacity check compares 1, 2 and 4 same-sized writer hosts at the same durability level. Measure sustained appends, approval and authorized evidence-read p99, oldest wakeup and per-writer CPU and disk. Include reverse citations with cold caches, one hot stream and long binary uploads. The single-primary HTTP trials are the baseline. [Single-primary HTTP trials with binary uploads](postgres-observations.json)
