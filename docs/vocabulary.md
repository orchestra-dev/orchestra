# Vocabulary

The vocabulary is the types, properties and checks that give records their meaning. Orchestra builds its vocabulary from scratch. It doesn't import, vendor or map existing ontologies. Orchestra ships the core vocabulary, and an agent proposes each customer's vocabulary from the customer's own evidence for a person to review. [Types](records.md#types) · [Relation rules](records.md#relation-rules) · [Refusal reports](records.md#refusal-reports)

A vocabulary has two parts. Its taxonomy is its types, each with a definition and a parent, forming one tree. Its ontology adds properties, the relation rules on each type and checks.

## Core vocabulary

The core vocabulary holds the bootstrap type and a type for each kind of record the core reads, including type, property and check. The core vocabulary fixtures hold one file per stream, and each file validates against the vocabulary schema. [Vocabulary schema](examples/vocabulary/vocabulary-v1.schema.json) · [Types](examples/vocabulary/types) · [Properties](examples/vocabulary/properties) · [Checks](examples/vocabulary/checks) · [Decision type](examples/vocabulary/types/decision.json)

### Open and closed types

The core vocabulary marks each type open or closed to subtyping. These types are open:

- observation
- claim
- interpretation
- assessment
- decision
- source capture

A customer can therefore declare a security approval as a subtype of decision. A run accepts a security approval wherever a rule targets decision, and the core's decision rules still apply to it, including the check that its visit is live. A customer can also declare its own kinds of source capture, such as a Teams message revision.

These runtime, configuration and vocabulary types are closed:

- visit
- visit state
- transition
- operation
- attempt
- outcome
- admission
- command
- start command
- completion command
- access set
- authority
- actor
- grant
- delegation
- stance
- workflow
- capability
- binding
- release
- route
- activation
- brief
- vocabulary snapshot
- project
- project name
- stream
- stream name
- name release
- type
- property
- check
- bootstrap

Properties have no subproperties. Command is closed to customers, and the core vocabulary declares its two subtypes, start command and completion command.

### Value schemas and state

Each type revision holds the JSON Schema of its records' values. The core vocabulary's value schemas name only the fields the design documents give each record, such as a decision's answer and rationale. A subtype may add fields. Eight types set state, and each names its state key's namespace and the fields and relations that form the key:

| Type | Value fields | Namespace | Key fields | Key relations |
| --- | --- | --- | --- | --- |
| grant | `role`, `kind` | `grant` | `role` | `actor` |
| start command | `workKind` | `start` | none | `brief` |
| completion command | none | `complete-visit` | none | `visit` |
| outcome | `outcome` | `outcome` | none | `command` |
| visit state | `state` | `visit` | none | `visit` |
| project name | `name` | `project-name` | none | `project` |
| stream name | `name` | `stream-name` | `name` | none |
| name release | `name` | `stream-name` | `name` | none |

A stream-name record and a name-release record share the `stream-name` namespace, so the newest record under a name says whether a stream holds it. Both have a `stream` relation to the stream's declaration. [Stream names](records.md#stream-names)

[State keys](records.md#state-keys) · [Current state](https://github.com/JimLundin/orchestra/issues/7)

## Vocabulary projects

A project's kind is part of its project declaration and can't change. It is `system`, `vocabulary` or `work`. [Projects and streams](records.md#projects-and-streams)

The system project holds the core vocabulary. Each deployment has one vocabulary project, which holds the customer's taxonomy and ontology. Only system and vocabulary projects may publish types, properties and checks, so the core refuses a type published from a project of kind `work`. [#71](https://github.com/JimLundin/orchestra/issues/71) chooses each project's view by its kind.

One bootstrap transaction creates the system project. It appends the bootstrap type, which pins itself, and the types its other records pin, among them the stream, project and project-name types. Then it appends the system project's declaration and name, a system actor and the stream declarations of the system project's streams. The core vocabulary's other types, properties and checks follow in those streams. [The bootstrap transaction](records.md#the-bootstrap-transaction)

## Proposals

The vocabulary agent writes a proposal as draft revisions of types, properties and checks in the vocabulary project. It proposes the taxonomy first and the ontology after it, because relation rules target types.

Each proposed type or property cites example observations under an `example` relation. A proposal keeps the access of everything the agent read, as a session record does. [Evidence access](agents-and-evidence.md#evidence-access)

The agent proposes after setup, once connectors have collected evidence, and when a person asks. Proposals the agent starts on its own wait for the event triggers that [#6](https://github.com/JimLundin/orchestra/issues/6) shapes.

## Review and publication

A person reviews the proposal in an ordinary workflow run in the vocabulary project. The project's grants decide who may approve. An approval starts publication, which runs the publication check that workflows also use. [Authoring and publication](workflow-domain-model.md#authoring-and-publication) For a vocabulary, the check requires the following:

1. The parent links form a tree.
2. Every parent and every target names a declared type.
3. A subtype only tightens what it inherits, including a type moved under a new parent.
4. Every relation rule names a property.
5. No type subtypes a closed type.

A failed check returns a refusal report and leaves the proposal in draft. For a cycle in the parent links, the report names the type and the `parent` relation. For a subtype that raises an inherited maximum, it names the relation and the parent's relation rule. Moving a type is a new revision, and the check runs it against its new parent's relation rules.

A published revision cites the approving decision and carries the vocabulary project's access, so every project of the deployment can read it. The examples stay on the proposal under their source's access. A reader without access to an example's source reads the published type revision and its approving decision, and is denied the example.

## Snapshots and retirement

Publishing appends a vocabulary snapshot. The snapshot lists the exact revision of every type, property and check that the vocabulary publishes. A working project's release references a snapshot, and admission pins it to the run. [Admission and triggers](workflow-domain-model.md#admission-and-triggers)

Nothing is deleted. Retiring a type leaves it out of the next snapshot, so a run under that snapshot can't append a record of the type. Records written under earlier snapshots keep their pinned revisions and stay valid.
