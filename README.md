# Orchestra

Orchestra is a platform where people direct project agents and review their work. A project defines an agent's instructions, model and tools. A workflow determines who may act. A reviewer can follow a decision to the exact tool result or source revision it relied on, even after the agent stops.

![People, agents and connectors use the same Orchestra contract. The shell invokes providers and commits the pure core's decisions through typed adapters.](docs/diagrams/workflow-plugins.svg)

| Design | Where to read |
| --- | --- |
| Actors, delegations, agent sessions and current evidence access | [Agents and evidence](docs/agents-and-evidence.md) |
| Workflow drafts, publication, pinned runs, visits and transitions | [Workflow lifecycle](docs/workflow-domain-model.md) · [Executable release definition](docs/examples/workflow-authoring/release.json) |
| Five core entities and the transaction rules that give a citation its meaning | [Records and schema](docs/records.md) · [Editable DBML](docs/model.dbml) |
| One review from the agent's question to the publisher's receipt | [Candidate B walkthrough](docs/release-example.md) |
| Browser, managed runner, plugin boundary and durable work | [Pilot stack](docs/stack.md) |
| Stream ownership, record addresses, binary evidence and recovery | [PostgreSQL storage](docs/storage.md) · [Measured results](docs/verification/README.md) |

The pilot uses TypeScript, Effect and a single PostgreSQL 18 primary. The multi-writer trial uses K3s, StackGres and Citus to place independent streams on writable hosts. [Architecture decisions](docs/adr) · [Glossary](GLOSSARY.md)
