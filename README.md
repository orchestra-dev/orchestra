# Orchestra

Orchestra is a platform where people direct project agents and review their work. A project defines an agent's instructions, model and tools. A workflow determines who may act. A reviewer can follow a decision to the exact tool result or source revision it relied on, even after the agent stops.

## Design decisions

**Start on one primary, with a planned path to petabyte scale.** The pilot keeps every stream and record on one database primary with no replicas. One transaction commits a decision, its citations and an outbox record for the wakeup that follows it. The [workflow runtime contract](docs/records.md#workflow-runtime-contract) says how the shell turns that record into a wakeup. [Scaling past one primary](docs/scaling.md) sets out the steps a deployment takes as the store grows, in the order it takes them.

**Deploy on any container platform.** The shell, the agent runner and the database run wherever a container platform can schedule them. The deployment design is open. [#3](https://github.com/JimLundin/orchestra/issues/3)

**Replace any provider on its own.** The core decides, and the shell reaches everything outside the core through ports the core owns. A provider implements one port. Any provider can be replaced without replacing the others, and a port's messages can be serialized, so a replacement can run in another process or be written in another language. The deployment binds storage, the document store, the workflow runtime and the agent runner for every project. A project release binds each capability that its workflows declare.

**Keep history append-only and citations exact.** Each workflow definition, occurrence and interpretation is an immutable typed record in a stream. A citation names the exact record it relies on, and a correction appends a new record. A reviewer can therefore reopen what a decision relied on after the agent runner and the providers stop.

## Reading the design

Start with [How Delivery releases candidate B](docs/release-example.md). It follows one review from the agent's question to the provider's receipt, and each step links to the design document that explains it. [Pilot results](docs/verification/README.md#pilot-on-one-primary) record the trials the pilot relies on.

[The vocabulary](docs/vocabulary.md) describes the types, properties and checks that give records their meaning, and how an agent proposes a customer's vocabulary for a person to review.

[Scaling past one primary](docs/scaling.md) describes what changes as the store grows. Deployment is open and has no document yet. [#3](https://github.com/JimLundin/orchestra/issues/3)

The [glossary](GLOSSARY.md) defines each term the documents use.
