# Orchestra

Orchestra is an agent platform where people direct project work. In the proposed application, a user gives an agent a task, follows its work, answers its questions and decides what to do with the result. A project defines its agents' instructions, models and tools. Orchestra runs those agents and keeps their session logs and the evidence behind workflow decisions in PostgreSQL, where the application can retrieve them. This repository holds the design, research and trial results.

## Design

- Start with the entities and lifecycles of a workflow, its published revisions and the runs that execute them. [Workflow domain model](docs/workflow-domain-model.md)
- Follow one release request through its pinned workflow, an owner's Teams reply, the reviewer's decision and the publisher's receipt. [Workflow and evidence map](docs/workflow-plugins.md)
- Follow a user's task through an agent session, a question and a review in the [application model](docs/software-factory-application-model.md#working-with-an-agent-in-orchestra).
- Read the [agent runner and first trial](docs/software-factory-stack.md#running-a-project-agent) for the proposed stack and where an approved external MCP interface could fit. [Actor model](docs/software-factory-application-model.md#people-and-agents-as-actors)
- See how [PostgreSQL coordinates TypeScript nodes](docs/software-factory-stack.md#choosing-the-backend-for-an-organisation) and compare [workload sizes and database architectures](docs/research/storage-architecture-trials.md#which-database-owns-a-write).
- Follow a review decision through the [architecture and ERD](docs/software-factory-data-model.md), then inspect the [field guide](docs/software-factory-model-reference.md) and [editable DBML](docs/software-factory-model.dbml). The [diagram PDF](docs/diagrams/software-factory/software-factory-diagrams.pdf) is available for offline reading.
- Read the [PostgreSQL capability map](docs/software-factory-postgres.md) for the current stack and the combinations tested together. The [stack comparison](docs/software-factory-stack.md) and [data locality proposal](docs/software-factory-locality.md) explain the alternatives.

## Research

- [Agent harnesses and the PostgreSQL restart trial](docs/research/agent-harnesses.md) · [PostgreSQL diagnostics, recovery and search options](docs/software-factory-postgres.md#diagnostics-recovery-and-evidence-search)
- [Software factory foundations](docs/software-factory-foundations.md) and [architecture research](docs/research/software-factory-architecture.md)
- [Open-source factories](docs/research/open-source-software-factories.md) and [data-defined workflows, including Warp](docs/research/configurable-software-factories.md)
- [Evidence gathering across internal systems](docs/research/knowledge-gathering.md) and [sources for the data model](docs/research/software-factory-model-provenance.md)
- [AI Engineer presentation survey](docs/research/ai-engineer-full-survey.md), [survey workbook](docs/research/ai-engineer-presentation-survey.xlsx) and [factory talk guide](docs/research/ai-engineer-software-factory-talks.md)
- [Workflow engine trials](docs/research/workflow-engine-comparison.md), [trial fixtures and results](docs/research/workflow-engine-trials.zip) and [SpacetimeDB contention analysis](docs/research/spacetimedb.md)
