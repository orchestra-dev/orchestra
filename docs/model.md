# The model

Orchestra's model has four building blocks: histories, records, links and types. Everything else, including authority, procedures, evidence, agents and a customer's own ontology, is expressed with these four. This document describes them. [Foundations](foundations.md) says why they have to behave this way.

## Histories

A history is an ordered sequence of records about one thing. A project has a history, and so do a procedure, a run of that procedure, an actor, a type and a source of evidence. A history gives its subject a lasting identity: the subject is its history, and everything that has been said about it is in that history, in order.

A history only grows. Its order is the order in which records were accepted, and that order is the only order Orchestra promises. Order between histories comes from links, not from time.

## Records

A record is one immutable statement: something happened, something was asserted, or a new version of something was published. Every record has:

- **its history**, and its place in that history's order;
- **its type**: the exact version of the description it was written under;
- **its author**: the actor that recorded it;
- **its access**: what a reader must be allowed to read before Orchestra shows it;
- **its content**: the facts it holds about itself;
- **its links**: the other records it relates to.

A record is never edited or removed. To correct it, revoke it or replace it, a newer record says so.

## Links

A link connects a record to one exact other record under a relation, such as *cites*, *answers*, *is about* or *was opened by*. A link always names an exact record, never "whatever is current", so what it points at can't change after it is written.

A record's links are part of what it says. The relation gives the link its meaning, and the types of the two records say which relations are allowed between them. A link can cross histories: a decision in a run's history can cite an observation in a source's history.

## Types

A type describes a kind of record:

- **Definition:** what the kind means, in words.
- **Content:** the facts each record holds, with their shapes.
- **Relations:** the relations its records may use, with the types each may point at and how many links each allows.
- **Rules:** the rules that must hold when a record is accepted.
- **State:** whether its records set state, and what identifies that state.

A type is itself a history of type records, so describing a new kind, or changing one, is recording new records like anything else. A record names the exact version of its type, so records written under an earlier version keep the meaning they were written with.

Relations are described the same way. A relation is a record that says what the link means, so a reader, a person or an agent, can look up what *cites* or *approved by* means instead of guessing from a label.

A type can name a parent type. A record of the child is acceptable wherever its parent is, and the child can only narrow what the parent allows. That gives the types a hierarchy, the taxonomy, without a separate mechanism.

[Taxonomy, ontology and data model](meaning.md) describes how a set of types is built up and evolves.

## Current state

Some records set state: a grant gives a role, a configuration picks the procedures a project runs, a project record gives the project's name. The type says what identifies the state, such as "this role for this actor". The current state is the newest record in the history with that identity. Nothing else holds it, so it can't disagree with the history.

Anything that needs a different shape for reading, such as an inbox, a search, a table for a report, is a view derived from histories. A view can lag and can be rebuilt. It is never consulted for authority, access or progress.

## Accepting a record

Orchestra accepts new records into a history only through its core. The core checks:

1. the content against the record's type;
2. each link against its relation's allowed targets and counts;
3. the type's rules, some of which read current state, such as whether a step is still open;
4. that the author may write this record now, or, when the author acts under a mandate, that the mandate is current and covers the role, and the actor it represents may write it;
5. that the author, and the actor it represents, were allowed to read what the record cites.

It decides against the history as it stood when it read it. If the history has moved since, it reads again and decides again, so two conflicting records can't both be accepted.

When the core refuses, it says which type, relation or rule failed and why, in terms an agent can act on.

## What is fixed and what is described

A small set of types is fixed, because the core acts on them:

| Area | Types |
| --- | --- |
| Description | type, relation |
| Identity and authority | project, actor, grant, mandate, access |
| Work | procedure, configuration, run, step, transition, decision, request, outcome |
| Evidence | observation, interpretation |
| Agents | session step |

Their meaning is behaviour: the core checks a grant before an action, opens and closes steps, and records requests and outcomes. Everything else is described. A customer's types mean something to the people and agents who use them, and the core holds them to their descriptions, but it attaches no behaviour to them.

The fixed types are described in the same way as any others, so a reader finds what a decision or a grant is exactly where they would find what a customer's "supplier contract" is.
