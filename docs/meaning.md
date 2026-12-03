# Taxonomy, ontology and data model

Orchestra holds what things mean in the same model as the things themselves. This document describes the three layers of meaning, how a customer's are built up from nothing, and how they change without breaking what was recorded before. [The model](model.md) describes types and relations, the two building blocks used here.

## Three layers

| Layer | Question it answers | Made of |
| --- | --- | --- |
| **Taxonomy** | What kinds of thing are there, and which kinds are special cases of others? | Types and their parents |
| **Ontology** | How can things relate, and what must be true when they do? | Relations, which types each relation connects, how many, and rules |
| **Data model** | What does a record of each kind hold, and what does it link to? | Each type's content and allowed links |

In a conventional system the data model comes first: tables and columns, with meaning in documentation or in people's heads. Here the order is reversed.

1. **The taxonomy comes first.** "A security approval is a kind of decision" is said before anything is stored.
2. **The ontology adds relations** that carry meaning. "A decision cites evidence" is a relation with a definition, and the definition is a record anyone can read.
3. **The data model follows from both.** A type's record holds only the facts that belong to the thing itself. Everything that relates it to something else is a link under a relation the ontology defines.

The data model is therefore not a separate artefact to keep in step with the ontology. It *is* the ontology's types, read as shapes.

## What the core ships

Orchestra ships the fixed types and relations it needs to work: identity, authority, access, procedures, evidence and agent sessions. They form a small starting taxonomy and ontology, described in the same records a customer's would be. A customer's types can be children of the fixed ones. A customer's "security approval" can be a kind of decision, and then everything the core does with decisions it does with security approvals too.

## Building a customer's meaning

A customer starts with no ontology of their own, and Orchestra doesn't import one. Their meaning is built from their own evidence and reviewed by their own people.

1. **Collect.** Connectors bring in observations: messages, documents, tickets. These need only the fixed types.
2. **Propose a taxonomy.** An agent reads the observations and proposes types, each with a definition, a parent and examples cited from the observations. The proposal is a set of draft type records, and it carries the access of every example it read.
3. **Review.** A person reviews the proposal through an ordinary procedure: a step waiting for a decision, made under a grant, citing the proposal. Approval publishes the types. Rejection publishes nothing.
4. **Propose an ontology.** With types in place, the agent proposes relations between them, such as *supplies*, *owns* or *supersedes*. Each has a definition, the types it connects, how many it allows, and examples. Review works the same way.
5. **Use it.** Agents and people now record facts in the customer's own terms. An interpretation can claim "supplier X *supplies* component Y", citing the message it came from. The core checks the claim against the published relation.

The process uses only the model's own parts: draft records, links to examples, a review procedure, decisions and grants. Setting up meaning is a feature built on the model like any other, not a separate system. [Features](features.md#meaning)

## Checks on a set of types

Before a proposal is published, the core checks that it hangs together:

- Every type has at most one parent, and parents form a tree.
- Every parent, relation target and relation exists.
- A child only narrows its parent. It may add facts and relations, but it may not allow more links, other targets or looser content than its parent.
- Every relation a type allows names a defined relation.
- Only types meant to be extended are extended. A customer can add a kind of decision but not a kind of grant, because the core's behaviour depends on what a grant is.

A failed check returns the proposal to draft with the reason, in terms the proposing agent can act on.

## Changing meaning

Meaning changes. A type is split, two are merged, a relation turns out to be too loose. The model handles change by adding records, never by migrating old ones.

- **A new version of a type** is a new record in the type's history. New records use the new version. Old records keep the version they were written under and stay valid under it.
- **Retiring a type** means publishing a set of types without it. Nothing already recorded changes.
- **Reclassifying old records**, such as deciding that some records of one type are really another, is done with new records that link to the old ones and say so. The old record and its original meaning stay readable.
- **A run keeps the meaning it started with.** A procedure run is pinned to the set of types published when it started, so it isn't disturbed by a change part way through.

What a record meant when it was written is always recoverable. This is the property a migrated table loses.

## What remains open

- How a set of published types is named and pinned, as one unit a project selects.
- How far a check on a child type can go, for example whether it can narrow a relation's targets to a child of the original target.
- How a project reuses another project's types, and who may extend them.
- Whether old records can be shown under a newer version of their type, and how a reader sees which version they are looking at.
