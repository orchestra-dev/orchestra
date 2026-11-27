# Orchestra

Orchestra is a software factory for running versioned workflows and recording the evidence behind their decisions. In the design, a connector can collect evidence on one host and a workflow worker can cite it on another. This repository holds the project design, research and trial results.

## Design

- Start with the [application model](docs/software-factory-application-model.md) for workflow execution, evidence access and the five core entities.
- See how a person and an agent can each start a run or decide a review. [Actor model](docs/software-factory-application-model.md#people-and-agents-as-actors) · [Application stack and first trial](docs/software-factory-stack.md#connect-people-and-agents)
- Follow a review decision through the [architecture and ERD](docs/software-factory-data-model.md), then inspect the [field guide](docs/software-factory-model-reference.md) and [editable DBML](docs/software-factory-model.dbml). The [diagram PDF](docs/diagrams/software-factory/software-factory-diagrams.pdf) is available for offline reading.
- Read the [PostgreSQL capability map](docs/software-factory-postgres.md) for the current stack and the combinations tested together. The [stack comparison](docs/software-factory-stack.md) and [data locality proposal](docs/software-factory-locality.md) explain the alternatives.

## Research

- [Software factory foundations](docs/software-factory-foundations.md) and [architecture research](docs/research/software-factory-architecture.md)
- [Open-source factories](docs/research/open-source-software-factories.md) and [data-defined workflows, including Warp](docs/research/configurable-software-factories.md)
- [Evidence gathering across internal systems](docs/research/knowledge-gathering.md) and [sources for the data model](docs/research/software-factory-model-provenance.md)
- [AI Engineer presentation survey](docs/research/ai-engineer-full-survey.md), [survey workbook](docs/research/ai-engineer-presentation-survey.xlsx) and [factory talk guide](docs/research/ai-engineer-software-factory-talks.md)
- [Workflow engine trials](docs/research/workflow-engine-comparison.md), [trial fixtures and results](docs/research/workflow-engine-trials.zip) and [SpacetimeDB contention analysis](docs/research/spacetimedb.md)
