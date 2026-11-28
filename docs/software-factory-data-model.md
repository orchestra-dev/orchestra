# Software factory architecture and data model

**Workflow** defines how a project does its work and records what happened in each run. **Evidence** records what people and systems observed, what claims those observations bear on, and how they were interpreted. A **decision** connects them when a workflow uses evidence to authorize a particular step. [Download the architecture and ERD (two-page PDF)](diagrams/software-factory/software-factory-diagrams.pdf)

## Architecture

[![Workflow and evidence. A run pins a definition and opens a visit. Sources supply observations independently or on request. A decision for the visit cites a specific interpretation through an assessment. A transition records the advance once it occurs.](diagrams/software-factory/architecture.png)](diagrams/software-factory/architecture.png)

| Component | Project-defined data | What the factory guarantees |
| --- | --- | --- |
| **Workflow** | Step graph, transition rules, capabilities, evidence requirements and who may decide. Scoring and evidence gathering can each be workflows. | A run pins its definition. The state graph records each visit, any decision that authorized it to advance and the observed transitions. Returning to the same step creates a new visit. |
| **Evidence** | Source bindings, claim types, predicates and ways an observation can support, qualify or contradict a claim. | Each interpretation names the claim, observation, interpreter and stance. The observation identifies the source revision. Authorized runs can reuse the interpretation. A later interpretation has its own identity. |

Both components can begin as modules in one application. A runtime advances workflow visits. Source providers translate systems such as Teams, Outlook, GitHub and CI into observations with provenance and access rules. Workers perform requested actions and return provider results as evidence. Changing the runtime or a source provider must preserve the identities and history on which decisions depend. [Editable architecture diagram](diagrams/software-factory/architecture.svg) · [Runtime contract](software-factory-model-reference.md#runtime-contract)

## Where the two graphs meet

Engineering is reviewing spec B. The workflow asks whether its owner approved that revision. Evidence intake has already captured a Teams reply, "approved." To use it, the review needs an interpretation that ties the passage to the claim *the owner approved spec B*. The factory checks the claim's subject against the visit's expected revision and verifies the approver's authority. It writes a decision in the run history with an assessment that cites the exact interpretation. The run records the transition when the runtime confirms that the visit advanced.

Evidence can arrive before the review opens, in response to a request, or after the decision. A later reading can dispute what the owner approved. A reviewer can recover the interpretation the decision used and inspect the new evidence under current access rules. The project's workflow determines whether to reopen review. [Stale approvals, conflicting evidence and lost receipts](software-factory-model-reference.md#three-cases-that-test-the-boundary)

## Where a workflow lives

A **Project** is a named scope for workflow configuration. Its two fields are a stable ID and a display name. The active release is selected through the project's activation stream. That release can route requests to a workflow defined in the same project or to an authorized revision published elsewhere.

| Project | What its release selects for a request | Steps in the selected record |
| --- | --- | --- |
| Delivery | Release workflow, revision 3 | Prepare change, approve, deploy |
| Procurement | Onboarding workflow, revision 2 | Collect documents, verify supplier, approve |

Run 42 starts in Delivery and pins release workflow revision 3. Engineering prepares the change, a Security reviewer with the required grant approves that revision, and Operations deploys it. Each handoff creates records in the same run stream. Publishing workflow revision 4 while the reviewer waits leaves the run pinned to revision 3. [Definition format and admission rules](software-factory-model-reference.md#definition-format)

## Data model

The factory uses a **directed, typed graph** for evidence and execution history. A decision, a visit and an interpretation each have an identity. A role gives a connection its meaning and direction. A decision refers to its visit. An assessment cites an interpretation. The figure shows the same citation as a native property graph and as rows in the candidate relational store.

[![A native CITES relationship connects assessment-2 to evidence-4. The ERD below stores this edge as a Reference row, requires one project per stream, and maps run-42, complete-visit and visit-5 to command-9.](diagrams/software-factory/core-erd.png)](diagrams/software-factory/core-erd.png)

In the schema, `Record` is the graph node and `Reference` is its directed edge. The field guide follows the same example through every ERD column. It also compares the current table names with graph and event-store terminology. [21 fields with examples](software-factory-model-reference.md#field-guide) · [Entity names and proposed changes](software-factory-model-reference.md#names-in-the-erd)

### What a native property graph would store

A citation in this ERD takes two records and a reference row. In a Neo4j-style property graph it takes two nodes and a directed relationship. This pattern shows the same assessment and interpretation as the ERD. The IDs abbreviate stable application IDs. Neo4j recommends application-generated IDs for references that must outlive a transaction. [Property graph elements](https://neo4j.com/docs/getting-started/appendix/graphdb-concepts/) · [Neo4j element IDs](https://neo4j.com/docs/cypher-manual/current/functions/scalar/#functions-elementid)

```cypher
(:Assessment {id: 'assessment-2', outcome: 'met'})
  -[:CITES {ordinal: 0}]->
(:Interpretation {id: 'evidence-4'})
```

| Factory question | Current relational design | Native property graph option |
| --- | --- | --- |
| What does this assessment say? | `Record.value` contains `{"outcome":"met"}`. `Reference.role` gives the edge its name, `cites`. | The assessment node has an `outcome` property. The relationship has the type `CITES`. Keep an ordinal if citations occupy numbered slots under the assessment's definition. |
| How do we read this the same way later? | The run pins the workflow revision. Each record's `type_id` pins its type definition. Events have unique positions in their run stream. | A run can point directly to its workflow revision and its visits. A node label identifies its kind. Where the meaning can change, keep a link to the exact type revision. Represent append order explicitly wherever the runtime relies on it. |
| Is this visit completion a retry? | A `Reservation` row reserves one completion command per visit in the run. | Put the run ID and visit ID on a `Completion` node with a unique pair. The node's label supplies the operation kind. |
| Which configuration applies to this run? | Its stream has one `project_id`. At admission the project activation selects the release and the run pins the workflow. | A run can link directly to the activation and workflow revision. Step rules and actor grants determine who may perform each action. |

**What a reservation covers.** Run 42 asks to complete visit 5. Before creating a command, the writer already knows the run `run-42`, the operation `complete-visit` and its input visit `visit-5`. The writer can therefore look up the same three values after a timeout, even if it never received the generated command ID. Here `Reservation.value` is the visit ID. The composite primary key on `(scope_id, namespace, value)` gives that combination to one record, `command-9`. A first reminder for the same visit can reserve `visit-5` in the `first-reminder` namespace.

In the native option, the writer supplies both identity properties on every completion. A composite uniqueness constraint prevents two completions with the same run and visit. On a retry, the writer checks that the existing command agrees with the request. A provider's later receipt can establish what effect the command had. If a single record accumulates several identifiers from different systems, a separately constrained identifier pointing to that record becomes useful. For the single completion lookup, the constrained properties suffice. Neo4j's property uniqueness check covers nodes that have all constrained properties. [Neo4j composite constraints](https://neo4j.com/docs/cypher-manual/current/schema/constraints/create-constraints/)

**Project scope and permissions.** The project ID tells the factory where to resolve a run's configuration. A Security reviewer's grant determines whether they may approve spec B. The Teams source's access rules determine whether they may read the cited message. The same observation can supply evidence to authorized runs in several projects. [Neo4j graph concepts](https://neo4j.com/docs/getting-started/appendix/graphdb-concepts/) · [Neo4j access control](https://neo4j.com/docs/operations-manual/current/authentication-authorization/access-control)

### Follow one edge

Start at the highlighted `cites` arrow across the top. It connects `assessment-2` to `evidence-4`. The **Reference** table below it shows how the relational store represents that edge. Its source is the assessment, its role is `cites`, its ordinal is `0` for the first citation, and its target is the interpretation. Both endpoints are **Record** IDs. Follow the interpretation's `observation` link and then the observation's `source` link to recover the Teams message revision.

The interpretation gets a node of its own because the assessment needs to cite a particular reading of the message. The same interpretation also links to the claim, the interpreter and the stance they took. Another reader can dispute the claim and give a later decision a different interpretation to cite. [Example records and reference roles](software-factory-model-reference.md#from-message-to-decision)

### Why the other tables exist

| Table | Question it answers | Example |
| --- | --- | --- |
| **Project** | Which configuration scope contains this history? | Run 42 starts in Delivery. Its steps can involve people from several teams. |
| **Stream** | Which records share a continuing identity, and in what order did the factory append them? | In Delivery, `workflows/release` holds definition revisions and `runs/42` holds run events. The writer increments the run stream’s counter to assign the next event position. Causal links identify which visit a transition consumed. |
| **Reservation** | Which record has reserved this value under this rule? | In run 42, the completion command reserves visit 5 in the `complete-visit` namespace. A retry can find that command. Provider evidence establishes whether an external action took effect. |

The workflow definition has a different lifetime from a run. A project publishes its step graph as one **Record**. Step names and routes are local to that revision and live in its value. The run pins the definition and records each actual visit separately. If an author changes a route while run 42 is waiting, the factory can still interpret the visit using the revision the run selected.

### Which tables grow with the work?

Five tables describe five kinds of identity. Their growth rates differ.

| Table | What adds a row | What can become expensive |
| --- | --- | --- |
| `Project`, `Stream` | A project or an independent history, such as a run | Every append updates the owning stream's counter. One busy stream can cause lock waits even when the counter table is small. |
| `Record` | Each retained revision or occurrence | Payload bytes, including complete draft snapshots and committed tool results. Reading one exact record uses its primary key. |
| `Reference` | Each outgoing role slot | One evidence interpretation already links to its claim, observation, interpreter and stance. Both outgoing and incoming references have indexes. |
| `Reservation` | Each scoped key that must stay exclusive | Retries reuse a key. Distinct commands or provider IDs can keep adding keys. Expiring one too soon can let an old request run again. |

If a period adds **N records** averaging **L named references**, it adds **N × L reference rows**. The `type_id` on each record is a column and is excluded from L. For example, one million retained results at one record, two references and 10 KiB per result add one million record rows, two million reference rows and about 9.54 GiB of raw bodies. These illustrative counts exclude other events, compression, indexes, WAL and backups. Retaining every result at a sustained rate requires a growing storage budget. [Evidence roles](software-factory-model-reference.md#from-message-to-decision) · [Workload assumptions](software-factory-stack.md#what-would-establish-sufficient-capacity)

#### How large is the record history?

We loaded 512 streams in one project with 64 records per stream, two citations per record and one reservation per eight records. We repeated the load with a 96-byte and a 2 KiB text body. PostgreSQL 18.4 with Citus 14.2 measured the following on-disk sizes, including indexes and TOAST. The UUID directory maps a public record ID to its owning stream. [Physical layout](software-factory-locality.md#partitioned-record-storage-in-postgresql) · [Trial observations](research/record-growth-observations.json)

| Physical table | Rows | 96-byte body | 2 KiB body |
| --- | ---: | ---: | ---: |
| `StoredRecord` (history and payload) | 32,768 | 11.33 MiB | 95.27 MiB |
| `RecordAddress` (UUID directory) | 32,768 | 3.34 MiB | 3.34 MiB |
| **Logical `Record` subtotal** | **32,768 logical records** | **14.66 MiB** | **98.60 MiB** |
| `Reference` | 65,536 | 13.71 MiB | 13.71 MiB |
| `Reservation` | 4,096 | 0.91 MiB | 0.91 MiB |
| `Stream` | 512 | 0.25 MiB | 0.25 MiB |

Every retained agent log entry grows the record history and directory, even when it cites nothing. Links grow faster in rows when records average more than one named edge. At the worksheet's peak of 40,000 session records/s, two edges per entry would add 40,000 history rows, 40,000 addresses and 80,000 references each second. This is a peak scenario. Retained bytes depend on the sustained rate, payload sizes and retention period. Binary objects, WAL, standbys and backups add separate storage costs. [Workload assumptions](research/storage-architecture-trials.md#how-many-streams-would-the-organisation-create)

### Which parts can we partition?

`Record` guarantees both a globally unique `id` for citations and a unique `(stream_id, position)` for ordered history. Those keys share no column. PostgreSQL requires a partitioned table's primary key and every unique constraint to include its partition key. Partitioning this table by date, stream or record ID therefore requires a change in how at least one guarantee is enforced. Adding a date to the existing keys would weaken the guarantees across dates. [PostgreSQL partitioning limits](https://www.postgresql.org/docs/18/ddl-partitioning.html#DDL-PARTITIONING-DECLARATIVE-LIMITATIONS)

| If measurements identify this cost | Physical adjustment that preserves the core contract | Trade-off |
| --- | --- | --- |
| Link rows and indexes dominate maintenance | Hash-partition `Reference` by its source `record_id`. Its existing primary key includes that column. | Outgoing reads can select one partition. An incoming query with only `target_id` and `role` probes the reverse index in each partition. Compare both directions before adopting it. |
| Bulky payloads need separate storage management | Keep the record ID, stream position, type and access metadata in `Record`. For selected payload kinds, store the body once in a PostgreSQL `RecordPayload` table whose primary key also references `Record.id`, written atomically with the record. The adapter returns the same logical `Record.value` after the access check. | Bodies can be hash-partitioned by ID. Reads of those bodies gain a lookup. The identity table still grows by one row per record. PostgreSQL already compresses or moves oversized values out of line with TOAST, so compare the split against the current layout. [PostgreSQL TOAST](https://www.postgresql.org/docs/18/storage-toast.html) |

On PostgreSQL 18.7 a disposable schema check rejected all three proposed `Record` partition keys with both uniqueness guarantees present. A two-partition `Reference` table accepted the existing keys and foreign keys, rejected a duplicate role slot and a dangling target, and resolved a citation to a payload partitioned by record ID. The query plans selected one partition for an outgoing lookup and both reverse indexes for an incoming lookup. For the first capacity trial, the five physical tables provide the baseline. The partitioned candidate preserves both record keys by assigning global IDs to a narrow directory and stream positions to the full records. Measure rows and total bytes including indexes and TOAST, and record same-stream lock waits alongside evidence-read latency. [Partitioned record layout and constraint check](software-factory-locality.md#partitioned-record-storage-in-postgresql) · [PostgreSQL size functions](https://www.postgresql.org/docs/18/functions-admin.html#FUNCTIONS-ADMIN-DBSIZE) · [Existing stream concurrency check](software-factory-model-reference.md#consistency-at-the-write-boundary)

### Choosing a database

HASH, AiiDA and LinkedIn DataHub have published scaling results for related record models. Their cases cover paginating typed records, tracing evidence through many links and assigning revisions under concurrent writes. [Scaling a typed record graph](research/record-graph-at-scale.md)

When many processes work on one run, keep their computation parallel and serialize the short append that publishes each result. SpacetimeDB reducers can order those writes. Its current datastore also serializes writes to independent runs in the same database. Batching ready results can amortize contention on a busy stream with either store. [Many processes appending to one stream](research/spacetimedb.md#many-processes-appending-to-one-stream)

A relational store can reserve a scoped key and append a decision, its citations and its command in one transaction. The five tables let a team publish a new evidence type or workflow without migrating the shared schema. The cost shows up when following long chains through the same reference table and when validating what each role permits. A foreign key establishes that the cited record exists. The factory must check that the cited approval concerns the revision this visit expects.

A native graph database could represent the same interpretation as a node and its citations as relationships. Its query language could express a question such as "Which decisions relied on this message revision?" as a path through the graph. It would still need to preserve exact revision identities, check access on the path and reserve a completion key under concurrent writes. To choose a store, compare that provenance query and a race between two attempts to complete the same visit on representative data. We have exercised the relational representation in a fixture. We have no comparative benchmark for either workload. [Editable ERD](diagrams/software-factory/core-erd.svg) · [Full schema](software-factory-model.dbml) · [Write guarantees](software-factory-model-reference.md#consistency-at-the-write-boundary) · [Research behind the model](research/software-factory-model-provenance.md)
