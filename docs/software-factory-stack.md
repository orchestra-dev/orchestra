# Technology stack for the software factory

For a clean-sheet pilot, I recommend a Rust service, PostgreSQL, and independently deployable workers that communicate over HTTPS. Publish workflows as versioned JSON. Run the first installation with Docker Compose. [Application model](software-factory-application-model.md)

```text
Office 365 connector ── append observation ──┐
                                             ├── Factory API ── PostgreSQL
Review worker ── claim work, read, complete ─┘   + workflow       records, references,
                                                 interpreter      ready work
```

## What to choose first

| Layer | Recommendation | What the choice buys us |
| --- | --- | --- |
| Factory service | Rust, Tokio, Axum and SQLx | The API and workflow interpreter can share one transaction. Rust's exhaustive matching helps when adding an execution operation that every handler must account for. SQLx gives the writer explicit control over SQL and transaction boundaries. [Rust matching](https://doc.rust-lang.org/book/ch06-02-match.html) · [Axum](https://docs.rs/axum/latest/axum/) · [SQLx](https://docs.rs/sqlx/latest/sqlx/) |
| Workflow definitions and worker API | JSON definitions, JSON Schema 2020-12 and an OpenAPI 3.1 HTTP contract | Teams publish steps, transitions, capability bindings and evidence requirements as data. Schema validation checks shape. The publisher also resolves references, checks graph rules and pins exact revisions. A released worker can serve a new workflow that composes capabilities it already provides. [JSON Schema](https://json-schema.org/draft/2020-12) · [OpenAPI](https://spec.openapis.org/oas/v3.1.1.html) |
| Records, graph and ready work | PostgreSQL with typed columns, foreign keys and unique constraints for the core, plus JSONB for each record's declared value | One transaction can record a decision, its citations and the command it authorizes. Named references represent graph edges. Indexed SQL queries can follow them. Start evidence discovery with exact IDs and PostgreSQL text search behind the evidence API. [Store experiment](https://github.com/JimLundin/home/blob/5ed6b50908d9a46f96bd59a5396a723b30cb78c8/docs/software-factory-model-reference.md#consistency-at-the-write-boundary) · [PostgreSQL text search](https://www.postgresql.org/docs/current/textsearch-intro.html) |
| Workers and connectors | Separate processes that call the factory API. Use Rust for the first worker, or the language of a needed provider SDK. | A Python or TypeScript worker can handle the same capability contract. The API checks the worker's identity and grant. It also checks the effective reader's access before disclosing evidence. Connectors can move between hosts without changing a release. [Evidence access](software-factory-application-model.md#evidence-access) |
| Deployment | Container images and Docker Compose for the single-host pilot. Use Kubernetes Deployments for the API and each long-running worker role when operating a multi-node cluster. | Each role can restart or scale separately. The deployed database has its own persistent storage and backup lifecycle. Stable project and stream IDs keep physical placement open. [Docker Compose deployment](https://docs.docker.com/compose/how-tos/production/) · [Kubernetes Deployments](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/) · [Locality](software-factory-locality.md) |

TypeScript on Node.js is my alternative for the service if one language across a web UI and most connectors would save the team more time. TypeScript also supports exhaustive checks with discriminated unions. I favor Rust here because the first deliverable is a transactional interpreter and its workers can already choose their own languages. This is a maintenance judgment. We have no language performance comparison for this workload. [TypeScript narrowing and exhaustiveness](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)

## The runtime decision

The first interpreter would let a workflow invoke a capability, wait for evidence or a person, and decide which transition to take. The run pins its release and persists each wait. The interpreter owns progression. Workers perform external calls. Adding a payroll review or a software review that uses those operations takes a new definition. Adding an operation with new execution semantics takes code.

Use a small indexed table of ready work alongside the five domain entities. Write the command and ready item together. A worker calls the API to claim a compatible item. The service uses a short transaction with `FOR UPDATE SKIP LOCKED` and a lease. It checks the attempt token on completion so a replaced worker cannot advance the run. A replacement uses the same external operation key and reconciles the provider receipt before repeating a side effect. A lease alone cannot tell whether a provider already acted. [PostgreSQL claim semantics](https://www.postgresql.org/docs/current/sql-select.html) · [Factory recovery trials](https://github.com/JimLundin/home/blob/5ed6b50908d9a46f96bd59a5396a723b30cb78c8/docs/research/workflow-engine-comparison.md#what-happened-after-publication-lost-its-reply)

The cost of this choice is owning timers, recovery and inspection of stuck runs. If operator-managed human tasks or richer orchestration dominate the first workflows, I would try an existing runtime behind the same release and capability contracts. Earlier trials showed that Flowable could keep an exact child policy and reassign abandoned work, and Conductor OSS could execute an embedded child definition. Both needed factory code to verify what a person approved and to recover an external publication receipt. [Runtime comparison and fixtures](https://github.com/JimLundin/home/blob/5ed6b50908d9a46f96bd59a5396a723b30cb78c8/docs/research/workflow-engine-comparison.md)

## What could change the stack

| Observation | Choice to revisit |
| --- | --- |
| Multi-hop evidence queries are too slow, or keyword search misses relevant evidence in a representative set of questions. | Compare a graph or vector search index on those questions. Rebuild it from the records and enforce the same access checks on results. |
| Claim traffic delays record commits, or several independent consumers need durable delivery and replay. | Compare a separate broker fed from committed work. Measure claim delay and append latency before introducing another service. |
| Network round trips dominate writes for a project, or a site must write while disconnected. | Compare project-local storage, including replicated SQLite. Define how a cross-project reservation or citation survives relocation. SQLite WAL has one writer per database. The SpacetimeDB version previously inspected also serialized writes within a database. [SQLite WAL](https://sqlite.org/wal.html) · [SpacetimeDB and locality experiments](https://github.com/JimLundin/home/blob/5ed6b50908d9a46f96bd59a5396a723b30cb78c8/docs/research/spacetimedb.md#many-processes-appending-to-one-stream) |

**First validation.** Publish two workflow definitions that share a review capability. Have a connector append one observation and a worker on a second host cite it. Publish a new definition while the first run waits. Verify the waiting run uses its original revision, then interrupt a worker after the provider has acted and verify its replacement recovers the receipt. Trace the run, operation and attempt IDs across both hosts. Measure append and claim latency with concurrent runs. The previous tests covered stream locking and selected engine recovery cases. This proposed stack has yet to run that whole path.
