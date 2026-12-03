# Orchestra

Orchestra is a platform where people direct project agents and review their work. A project defines an agent's instructions, model and tools. A workflow determines who may act. A reviewer can follow a decision to the exact tool result or source revision it relied on, even after the agent stops.

## Design decisions

**Start on one primary, with a planned path to petabyte scale.** The pilot keeps every stream and record on one database primary with no replicas. One append commits a decision, its citations and the transition it causes. [Appending](docs/records.md#appending) The primary is a single Citus node that holds every shard. Its first migration distributes the tables by stream, so adding writers adds nodes and rebalances, and no data is migrated. [#37](https://github.com/JimLundin/orchestra/issues/37) [Scaling past one primary](docs/scaling.md) sets out the steps a deployment takes as the store grows, in the order it takes them.

**Deploy on any Kubernetes.** The shell, its workers and the database run on any Kubernetes cluster, in a cloud or on a customer's premises. One definition in the repository deploys an environment, and each deployment target supplies its own values. [Deploying Orchestra](docs/deployment.md)

**Replace any provider on its own.** The core decides, and the shell reaches everything outside the core through ports the core owns. A provider implements one port. Any provider can be replaced without replacing the others. The deployment binds storage, the secret store and source access for every project. A project's configuration binds each capability that its workflows use.

**Run workflows and agents on one durable runtime.** One engine drives a run from its pinned workflow revision, and every durable step, an agent's model and tool calls included, is a record in the run's stream. Orchestra runs no workflow server and no queue beside its database. [#61](https://github.com/JimLundin/orchestra/issues/61) · [#59](https://github.com/JimLundin/orchestra/issues/59)

**Define types at runtime.** A record's type is itself a record, with the record's value schema and the rules for its relations. The ontology is a graph of typed records, not a set of tables, so a new type or relation adds records and changes no schema. [Types](docs/records.md#types)

**Keep history append-only and citations exact.** Each workflow definition, occurrence and interpretation is an immutable typed record in a stream. A citation names the exact record it relies on, and a correction appends a new record. A reviewer can therefore reopen what a decision relied on after the agent runner and the providers stop.

## Reading the design

Start with [How Delivery releases candidate B](docs/release-example.md). It follows one review from the agent's question to the provider's receipt, and each step links to the design document that explains it. [Pilot results](docs/verification/README.md#pilot-on-one-primary) record the trials the pilot relies on.

[Scaling past one primary](docs/scaling.md) describes what changes as the store grows. [Deploying Orchestra](docs/deployment.md) describes how each environment is deployed and restored.

The [glossary](GLOSSARY.md) defines each term the documents use.
