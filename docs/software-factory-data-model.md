# Software factory architecture and data model

[Open the architecture and ERD together (two-page PDF)](diagrams/software-factory/software-factory-diagrams.pdf)

## Data model

**A stream has a history. A record captures one fact in that history. A reference says how that fact relates to another.** A workflow revision, an arrival at a step, a source observation and a review decision all fit this representation. Each has its own identity, a pinned type and the exact references needed to interpret it.

[![Five-table ERD. Project owns Stream, Stream orders Record, Reference connects a record to a target record, and Key binds a scoped external or retry identity to a record.](diagrams/software-factory/core-erd.png)](diagrams/software-factory/core-erd.png)

| Table | What one row means |
| --- | --- |
| **Project** | An ownership and access boundary, such as Engineering or Procurement. |
| **Stream** | A stable, named history within a project, such as the revisions of one workflow, the captures of a Teams message, or the events of one run. |
| **Record** | One immutable revision or occurrence at a position in a stream. Its type is itself an exact record, so the meaning of an old result can be recovered. |
| **Reference** | One named connection from a record to an exact target record. A decision can cite several interpretations, and several decisions can use the same interpretation. |
| **Key** | A name reserved for one record within a scope. The project can recognize the same requested publication across runs, and a connector can recognize a redelivered message. |

The first three concepts to follow on the ERD are **Stream**, **Record** and **Reference**. **Project** determines whose history it is. **Key** lets a writer recognize work it has already committed. [Editable vector ERD](diagrams/software-factory/core-erd.svg) · [Schema with every field and constraint](software-factory-model.dbml)

## Where a workflow lives

Engineering publishes the third revision in its `workflows/delivery` stream. The record contains the step keys, rules and conditions. Named references pin its reusable skills, capability contracts and predicates. Procurement publishes its own `workflows/onboarding` stream. Both can accept work called `request`.

| Project | What its release selects for a request | Steps in the selected record |
| --- | --- | --- |
| Engineering | Delivery revision 3 | Specify, implement, review, release |
| Procurement | Onboarding revision 2 | Collect documents, verify supplier, approve |

At admission, a new run stream starts with a record referring to the exact brief, workflow and activation. Each visit records its local step key. If Engineering publishes revision 4 while a review waits, the existing run still resolves `review` in revision 3. Procurement can later share that same revision through an authorized reference. [Definition format and admission rules](software-factory-model-reference.md#definition-format)

## Where the two graphs meet

An owner replies “approved” in Teams while Engineering is reviewing spec B. Intake captures that message revision. An **observation** refers to the capture and identifies the passage. A **claim** says the owner approved B. An **evidence** record refers to the observation, claim, interpreter and stance. A **decision** can cite that interpretation through its assessment and identify the grant and exact visit it authorized.

If someone reads the same reply differently, they can append a second interpretation. The earlier citation continues to resolve to the first. If the runtime later reports that the visit advanced, that is a separate record in the run stream. The state graph follows the causal references among execution records. The knowledge graph follows provenance and interpretation. A citation connects them. [Worked approval and recovery cases](software-factory-model-reference.md#from-message-to-decision)

## Architecture

[![A pinned project workflow and scoped source evidence meet at the decision handler. The runtime returns execution history. A worker returns the external provider receipt.](diagrams/software-factory/architecture.png)](diagrams/software-factory/architecture.png)

A runtime may share the factory process or implement the execution contract as a separate service. A capability provider handles an actual read or effect. Ordinary changes to workflows, criteria, scoring rubrics and knowledge vocabulary publish as data. A new kind of external effect requires an implementation. [Runtime contract](software-factory-model-reference.md#runtime-contract) · [Research and historical entity mappings](research/software-factory-model-provenance.md)
