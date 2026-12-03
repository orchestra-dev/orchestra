# Orchestra

Orchestra is a platform where people direct project agents and review their work. A project decides who may act and how its work proceeds. A reviewer can follow any decision to the exact evidence it relied on, even after the agent that produced it has stopped.

## Start here

[Foundations](docs/foundations.md) states what Orchestra is built on, without any choice of technology: history as the source of truth, exact links, meaning described in the same terms as everything else, current state read from history, authority checked at the moment of action, access that follows the source, pinned procedures, evidence chains, complete agent trails, recorded outside effects, and a core that decides. Every other document answers to it.

[How Delivery releases candidate B](docs/release-example.md) follows one review from the agent's question to the outside system's receipt.

## How the foundations are realized

These documents describe one way to build the foundations. They hold technology and scaling choices, and they change when the foundations do.

- [Records, references and write rules](docs/records.md) and the [logical schema](docs/model.dbml)
- [Workflow domain model](docs/workflow-domain-model.md)
- [Agents and evidence](docs/agents-and-evidence.md)
- [Stack](docs/stack.md), [scaling past one primary](docs/scaling.md) and [deployment](docs/deployment.md)
- [Pilot results](docs/verification/README.md)

The [glossary](GLOSSARY.md) defines each term the documents use.
