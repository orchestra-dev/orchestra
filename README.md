# Orchestra

Orchestra is a platform where people direct work and agents carry it out. Open a task in the browser, ask a project agent to investigate, then follow its finding to the tool result and source revision it cited. A person or a named agent can take the decision when they hold a project role the workflow accepts. This repository contains the architecture, executable examples and trial results.

## Architecture

| Part | Established design |
| --- | --- |
| Actors and agents | A project defines each managed agent's instructions, model and tools. Orchestra runs the session and keeps its complete committed log in PostgreSQL. An approved external agent can use scoped commands via MCP. [Actor roles](docs/adr/0001-people-and-agents-as-actors.md) · [Agent runtime](docs/adr/0002-orchestra-runs-project-agents.md) |
| Workflows and plugins | The browser builder and agents submit typed edits. A draft can be incomplete. Publication validates the whole graph under its pinned JSON Schema profile. A run pins its workflow revision and provider bindings. The pure core decides each transition. The shell calls providers and persists the result. Plugins submit evidence and read it through the core contract. [Workflow domain model](docs/workflow-domain-model.md) · [Plugin contract](docs/adr/0003-workflows-bind-capabilities-to-plugin-providers.md) |
| Evidence | A project names its streams. Each stream orders immutable records. References connect exact records, and reservations claim scoped keys. Opening a citation checks the reader's current access. [Data model and ERD](docs/software-factory-data-model.md#data-model) · [Evidence access](docs/software-factory-application-model.md#evidence-access) |
| Write ownership | Each stream has one writable owner. Several streams from one project can occupy different writers. The storage adapter routes reads and writes for a stream to its owner. Standbys are optional per writer for recovery or read capacity. [Stream placement decision](docs/adr/0004-distribute-stream-history-by-stream-id.md) · [Read routing diagram](docs/software-factory-locality.md#placing-streams-on-separate-database-hosts) |

[Follow a release decision from workflow definition to provider receipt](docs/workflow-plugins.md) · [Edit a workflow and run its validator](docs/software-factory-model-reference.md#how-a-workflow-is-checked) · [Core schema](docs/software-factory-model.dbml)

## Implementation trials

The pilot uses TypeScript and Effect on Node.js with one PostgreSQL 18 primary. Core-owned adapters use a typed ORM or query builder for persistence and the workflow SDK for durable work. Evaluate PostgreSQL extensions first when adding storage capabilities. In the **multi-writer trial** shown below, K3s places application and database pods, StackGres manages the database groups, and Citus routes each stream to its writer.

![Application and plugin contracts above the Citus coordinator, stream writers and recovery archive in the multi-writer trial.](docs/diagrams/software-factory/technology-stack.svg)

| Trial | Where the decision stands |
| --- | --- |
| Agent and workflow execution | Drizzle and the Absurd SDK committed an approval and wakeup together. LangGraph.js is the first runner to qualify for the full session and evidence contract. Pi Durable is the comparison. [Pilot stack and first integration trial](docs/software-factory-stack.md#running-a-project-agent) |
| Citations and binary evidence | Bare record UUIDs are the current contract. A citation carrying stream and record UUIDs is a trial candidate. The first binary extension trial uses `pgs3` on one primary. Stream-owned chunks have followed a Citus shard move. [Record addresses](docs/software-factory-locality.md#what-could-replace-a-bare-record-uuid) · [Document storage trials](docs/software-factory-postgres.md#documents-and-binary-evidence) |
| Horizontal capacity | Citus moved existing history between writers. On one shared VM, two writers handled fewer short appends per second than one. Sustained throughput on independent hosts and queue delay under load remain open. [Measurements and workload assumptions](docs/research/storage-architecture-trials.md#can-we-add-same-sized-writers) |

[Technology stack](docs/software-factory-stack.md) · [PostgreSQL capability map](docs/software-factory-postgres.md) · [Research, comparisons and trial fixtures](docs/research/README.md)
