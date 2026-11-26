# Software factory architecture and data model

**Workflow** defines how a project does its work and records what happened in each run. **Evidence** records what people and systems observed, what claims those observations bear on, and how they were interpreted. A **decision** connects them when a workflow uses evidence to authorize a particular step. [Download the architecture and ERD (two-page PDF)](diagrams/software-factory/software-factory-diagrams.pdf)

## Architecture

[![Workflow and evidence. A run pins a definition and opens a visit. Sources supply observations independently or on request. A decision for the visit cites a specific interpretation through an assessment. A transition records the advance once it occurs.](diagrams/software-factory/architecture.png)](diagrams/software-factory/architecture.png)

| Component | Project-defined data | What the factory guarantees |
| --- | --- | --- |
| **Workflow** | Step graph, transition rules, capabilities, evidence requirements and who may decide. Scoring and evidence gathering can each be workflows. | A run pins its definition. The state graph records each visit, any decision that authorized it to advance and the observed transitions. Returning to the same step creates a new visit. |
| **Evidence** | Source bindings, claim types, predicates and ways an observation can support, qualify or contradict a claim. | Each interpretation names the claim, observation, interpreter and stance. The observation identifies the source revision. Authorized runs can reuse the interpretation. A later interpretation has its own identity. |

Both components can begin as modules in one application. A runtime advances workflow visits. Source providers translate systems such as Teams, Outlook, GitHub and CI into observations with provenance and access rules. Workers perform requested actions and return provider results as evidence. Changing the runtime or a source provider must preserve the identities and history on which decisions depend. [Editable architecture diagram](diagrams/software-factory/architecture.svg) · [Runtime contract](software-factory-model-reference.md#runtime-contract)

## Where the two graphs meet

Engineering is reviewing spec B. The workflow asks whether its owner approved that revision. Evidence intake has already captured a Teams reply, "approved." To use it, the review needs an interpretation that ties the passage to the claim *the owner approved spec B*. The factory checks the claim's subject against the visit's expected revision and verifies the approver's authority. It writes a decision in the run history with an assessment that cites the exact interpretation. The run records the transition when the runtime confirms that the visit advanced.

Evidence can arrive before the review opens, in response to a request, or after the decision. A later reading can dispute what the owner approved. A reviewer can recover the interpretation the decision used and inspect the new evidence under current access rules. The project's workflow determines whether to reopen review. [Stale approvals, conflicting evidence and lost receipts](software-factory-model-reference.md#three-cases-that-test-the-boundary)

## Where a workflow lives

Engineering publishes the third revision in its `workflows/delivery` stream. The record contains the step keys, rules and conditions. Named references pin its reusable skills, capability contracts and predicates. Procurement publishes its own `workflows/onboarding` stream. Both can accept work called `request`.

| Project | What its release selects for a request | Steps in the selected record |
| --- | --- | --- |
| Engineering | Delivery revision 3 | Specify, implement, review, release |
| Procurement | Onboarding revision 2 | Collect documents, verify supplier, approve |

At admission, a new run stream starts with a record referring to the exact brief, workflow and activation. Each visit records its local step key. If Engineering publishes revision 4 while a review waits, the existing run still resolves `review` in revision 3. Procurement can later share that same revision through an authorized reference. [Definition format and admission rules](software-factory-model-reference.md#definition-format)

## Data model

The factory uses a **directed, typed graph** for evidence and execution history. A decision, a visit and an interpretation each have an identity. A role gives a connection its meaning and direction. A decision refers to its visit. An assessment cites an interpretation. The figure shows the same citation as a native property graph and as rows in the candidate relational store.

[![A native CITES relationship connects assessment-2 to evidence-4. The ERD below stores this edge as a Reference row, requires one project per stream, and maps run-42, complete-visit and visit-5 to command-9.](diagrams/software-factory/core-erd.png)](diagrams/software-factory/core-erd.png)

In the schema, `Record` is the graph node and `Reference` is its directed edge. The field guide follows the same example through every ERD column. It also compares the current table names with graph and event-store terminology. [21 fields with examples](software-factory-model-reference.md#field-guide) · [Entity names and proposed changes](software-factory-model-reference.md#names-in-the-erd)

### What a native property graph would store

A citation in this ERD takes two records and a reference row. In a Neo4j-style property graph it takes two nodes and a directed relationship. This pattern shows the same assessment and interpretation as the ERD. The IDs abbreviate stable application IDs. Neo4j recommends application-generated IDs for references that must outlive a transaction. [Property graph elements](https://neo4j.com/docs/getting-started/appendix/graphdb-concepts/) · [Neo4j element IDs](https://neo4j.com/docs/cypher-manual/current/functions/scalar/#functions-elementid)

```cypher
(:Assessment {id: 'assessment-2', outcome: 'met'})
  -[:CITES {ordinal: 0}]->
(:Interpretation {id: 'evidence-4'})
```

| Factory question | Current relational design | Native property graph option |
| --- | --- | --- |
| What does this assessment say? | `Record.value` contains `{"outcome":"met"}`. `Reference.role` gives the edge its name, `cites`. | The assessment node has an `outcome` property. The relationship has the type `CITES`. Keep an ordinal if citations occupy numbered slots under the assessment's definition. |
| How do we read this the same way later? | The run pins the workflow revision. Each record's `type_id` pins its type definition. Events have unique positions in their run stream. | A run can point directly to its workflow revision and its visits. A node label identifies its kind. Where the meaning can change, keep a link to the exact type revision. Represent append order explicitly wherever the runtime relies on it. |
| Is this visit completion a retry? | A `Reservation` row reserves one completion command per visit in the run. | Put the run ID and visit ID on a `Completion` node with a unique pair. The node's label supplies the operation kind. |
| Which team uses this workflow? | Every stream has one `project_id`. Each project activates a release that routes requests to a workflow revision. | A team can have a versioned adoption of a release. Admission resolves the route and pins the workflow revision. An ownership edge is useful where an identifiable party actually governs something. |

**What a reservation covers.** Run 42 asks to complete visit 5. Before creating a command, the writer already knows the run `run-42`, the operation `complete-visit` and its input visit `visit-5`. The writer can therefore look up the same three values after a timeout, even if it never received the generated command ID. Here `Reservation.value` is the visit ID. The composite primary key on `(scope_id, namespace, value)` gives that combination to one record, `command-9`. A first reminder for the same visit can reserve `visit-5` in the `first-reminder` namespace.

In the native option, the writer supplies both identity properties on every completion. A composite uniqueness constraint prevents two completions with the same run and visit. On a retry, the writer checks that the existing command agrees with the request. A provider's later receipt can establish what effect the command had. If a single record accumulates several identifiers from different systems, a separately constrained identifier pointing to that record becomes useful. For the single completion lookup, the constrained properties suffice. Neo4j's property uniqueness check covers nodes that have all constrained properties. [Neo4j composite constraints](https://neo4j.com/docs/cypher-manual/current/schema/constraints/create-constraints/)

**Project ownership and team adoption.** The current foreign key requires every stream to belong to one project. We introduced it so Engineering and Procurement could activate different workflows and control their configuration. Independent adoption requires a way to select a release for each team. It does not require assigning a single owner to every piece of evidence. Both runs can cite the same authorized Teams observation. The source's permissions govern access to the message. A person's grant to approve spec B is another fact again. Neo4j's graph model supplies nodes, labels, typed relationships and properties. Its access rules are configured separately. [Neo4j graph concepts](https://neo4j.com/docs/getting-started/appendix/graphdb-concepts/) · [Neo4j access control](https://neo4j.com/docs/operations-manual/current/authentication-authorization/access-control)

**Design recommendation.** Keep each run's pinned workflow and each decision's evidence trail in the domain model. Put ownership, release selection and access checks where the factory makes those decisions. Give a project an identity when it has its own configuration or delegated authority. Treat a universal project parent and a shared reservation table as options for storage. The ERD documents both assumptions in the current candidate.

### Follow one edge

Start at the highlighted `cites` arrow across the top. It connects `assessment-2` to `evidence-4`. The **Reference** table below it shows how the relational store represents that edge. Its source is the assessment, its role is `cites`, its ordinal is `0` for the first citation, and its target is the interpretation. Both endpoints are **Record** IDs. Follow the interpretation's `observation` link and then the observation's `source` link to recover the Teams message revision.

The interpretation gets a node of its own because the assessment needs to cite a particular reading of the message. The same interpretation also links to the claim, the interpreter and the stance they took. Another reader can dispute the claim and give a later decision a different interpretation to cite. [Example records and reference roles](software-factory-model-reference.md#from-message-to-decision)

### Why the other tables exist

| Table | Question it answers | Example |
| --- | --- | --- |
| **Project** | Who owns this history? | Engineering owns run 42. Current access rules govern who can read the run and the sources it cites. |
| **Stream** | Which records share a continuing identity, and in what order did the factory append them? | One stream holds the revisions of Engineering's delivery workflow. Another holds the events of run 42. Causal links identify which visit a transition consumed. |
| **Reservation** | Which record has reserved this value under this rule? | In run 42, the completion command reserves visit 5 in the `complete-visit` namespace. A retry can find that command. Provider evidence establishes whether an external action took effect. |

The workflow definition has a different lifetime from a run. A project publishes its step graph as one **Record**. Step names and routes are local to that revision and live in its value. The run pins the definition and records each actual visit separately. If an author changes a route while run 42 is waiting, the factory can still interpret the visit using the revision the run selected.

### Choosing a database

A relational store can reserve a scoped key and append a decision, its citations and its command in one transaction. The five tables let a team publish a new evidence type or workflow without migrating the shared schema. The cost shows up when following long chains through the same reference table and when validating what each role permits. A foreign key establishes that the cited record exists. The factory must check that the cited approval concerns the revision this visit expects.

A native graph database could represent the same interpretation as a node and its citations as relationships. Its query language could express a question such as "Which decisions relied on this message revision?" as a path through the graph. It would still need to preserve exact revision identities, check access on the path and reserve a completion key under concurrent writes. To choose a store, compare that provenance query and a race between two attempts to complete the same visit on representative data. We have exercised the relational representation in a fixture. We have no comparative benchmark for either workload. [Editable ERD](diagrams/software-factory/core-erd.svg) · [Full schema](software-factory-model.dbml) · [Write guarantees](software-factory-model-reference.md#consistency-at-the-write-boundary) · [Research behind the model](research/software-factory-model-provenance.md)
