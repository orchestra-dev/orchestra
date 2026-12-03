# Features on the model

Each feature of Orchestra is a set of types, the relations between them, and rules the core applies when it accepts their records. No feature has storage or state of its own. This document goes through the features and what each uses. [The model](model.md) · [Foundations](foundations.md)

## Projects and actors

A **project** is a history whose first record names it. Its grants, its configuration and its procedures belong to it.

An **actor** is a history for a person, an agent or a connector. Its records give its name and, for an agent, the instructions, model and tools it works with. Each new version is a new record, and an agent's session names the version it started with.

## Authority

A **grant** record gives an actor a role in a project, or revokes it. Its state is identified by the actor and the role, so the newest grant record for that pair is the current answer. The core reads it at the moment an actor acts. A procedure's rules name the roles allowed to decide them.

An agent holds grants exactly as a person does. Acting on someone else's behalf, where an agent's authority is limited by the person it works for, is open.

## Access

Every record names the **access** a reader must pass. An access record lists the sources whose permissions apply, such as "this message in this tenant", and many records share one. When someone reads a record, the core asks each of those sources whether that reader may read it now. Anything derived from protected material names at least the same access, so an agent's later reasoning stays protected once it has read something protected.

## Procedures and runs

A **procedure** is a history of published versions. A version holds steps and rules. A step waits for a decision or asks an outside system to act. A rule says which steps it moves from and to, which role may decide it, and what evidence it needs.

A **configuration** record in a project says which procedure versions new work uses. The newest one is current.

A **run** is a history of its own. Its first record pins the configuration and the exact procedure version. After that:

- **Steps.** Each arrival at a step is a step record, linked to whatever opened it.
- **Decisions.** A decision answers one open step. When the core accepts it, a transition record closes the step and opens the next ones in the same act.
- **Status.** A run's status, and each step's, is read from which steps are open. No record stores a status.

Where a procedure starts, when a run is finished, and how parallel branches join are open.

## Evidence

An **observation** is what a source said, captured exactly, with where it came from. An **interpretation** reads an observation as supporting or contesting a claim. A claim is a relation from the ontology applied to a subject, such as "the owner *approved* candidate B". A **decision** cites the interpretations and observations it relied on.

The ontology is what makes evidence checkable. Because a claim uses a defined relation, the core can compare a claim about candidate B with a step that expects candidate B, and refuse an approval of A. [Taxonomy, ontology and data model](meaning.md)

## Agents

An agent works inside a run. Each thing it does that must not be repeated or lost is a **session step** record: a call to a model, a call to a tool and its result, a question and its answer, a refusal. Together they are the agent's session. An agent resumes from its session steps, and a reviewer reads them to see exactly what the agent saw and did.

When the core refuses an agent's submission, the refusal goes back to the agent as the result of its tool call and is recorded as a session step.

## Outside effects

When a step asks an outside system to act, a **request** record is written first, with an identity that stays the same across retries. After the call, an **outcome** record holds what came back. A lost answer leaves the request without an outcome, which reads as unresolved. A retry reconciles under the same identity.

## Meaning

Setting up and evolving a customer's taxonomy and ontology is itself a feature:

- **Proposals** are draft type and relation records, linked to the observations that serve as examples.
- **Review** is an ordinary procedure, with a decision made under a grant.
- **Publication** appends the approved versions.

[Taxonomy, ontology and data model](meaning.md#building-a-customers-meaning)

## Views

An inbox of steps waiting for someone, a search across evidence, or a table for a report is a **view**: derived from histories, possibly behind, and rebuildable. Views are where tabular shapes belong. [Choosing the model](model-choice.md)

## Adding a feature

A new feature answers four questions:

1. What new types does it need, and are any of them kinds of existing types?
2. What relations connect them, and what does each mean?
3. What rules must the core check when it accepts them, and what current state do those rules read?
4. What views does it need for reading?

If a feature needs anything else, such as storage outside histories or state that isn't the newest record under an identity, that is a sign the model is missing something, and the model changes first.
