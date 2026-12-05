# Glossary

## The model

### History

An ordered sequence of records about one thing, such as a project, a procedure, a run, an actor, a type or a source. It only grows, and it is the thing's identity.

### Record

One immutable statement in a history. It has a type version, an author, an access, its own content and links to other records.

### Link

A connection from a record to one exact other record under a relation.

### Relation

What a link means, such as *cites* or *approved*. A relation is itself described by a record.
_Avoid_: role, which names authority

### Type

The description of a kind of record: its definition, its content, the relations it may use, its rules, and the state it sets. A type is a history of versions, and a record names the exact version it was written under.

### Parent type

The type a type is a special case of. A record of the child is acceptable wherever the parent is, and the child can only narrow what the parent allows.

### Rule

A condition the core checks when it accepts a record, such as that a step is still open or a grant is current.

### State

What a record sets, identified as its type declares, such as "this role for this actor". The current state is the newest record with that identity.

### View

A shape derived from histories for reading, such as an inbox or a report table. It can lag and be rebuilt, and nothing decides from it.

### Core

The part of Orchestra that accepts or refuses every record, against types, rules, authority and access.

### Refusal

What the core returns when it refuses a record: which type, relation or rule failed, and why.

## Meaning

### Taxonomy

The kinds of thing there are: the types and their parents.

### Ontology

How things may relate: relations, which types each connects, how many, and rules.

### Data model

What each type's records hold and link to. It follows from the taxonomy and the ontology.

### Fixed type

A type the core acts on, such as grant or decision. Customers can extend some fixed types but never redefine them.

### Proposal

Draft types or relations, linked to the observations that serve as their examples, awaiting review.

## Features

### Project

A history that owns grants, a configuration and procedures.

### Actor

A person, an agent or a connector, with a lasting identity. Every record names the actor that recorded it.

### Grant

A record giving an actor a role in a project, or revoking it.

### Mandate

A record in which an actor lets another act on its behalf, for some of its roles in a project, or withdraws that. An act on behalf names the mandate it relies on.
_Avoid_: delegation, impersonation

### Access

What a reader must be allowed to read, according to each source, before Orchestra shows a record.

### Procedure

A history of published versions, each a set of steps and the rules for moving between them.
_Avoid_: workflow, in new writing

### Configuration

The record in a project naming the procedure versions new work uses. The newest one is current.

### Run

One execution of a pinned procedure version, in a history of its own.

### Step

One arrival at a step of a run's procedure. It is open until a transition closes it.

### Transition

The firing of a rule. It closes steps, opens the next ones and names the decision that authorized it.

### Decision

An answer to an open step, made under a grant, citing its evidence.

### Observation

What a source said, captured exactly.

### Interpretation

A reading of an observation as supporting or contesting a claim: a relation applied to a subject.

### Evidence

The observations and interpretations a decision can cite.

### Session step

One recorded thing an agent did or was told: a model call, a tool call and its result, a question, an answer or a refusal.

### Request and outcome

A request records that an outside system was asked to act, under a stable identity. An outcome records what came back. A request without an outcome is unresolved.
