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

The factory uses a **directed, typed graph** for evidence and execution history. A decision, a visit and an interpretation each have an identity. A role gives a connection its meaning and direction. A decision refers to its visit. An assessment cites an interpretation. The ERD shows one way to store those nodes and edges in relational tables.

[![A decision in run 42 cites a Teams reply through an assessment, interpretation and observation. Below that example, the ERD shows Record as a node and Reference as an edge with its source, role, ordinal and target. Project, Stream and Key establish ownership, history and retry identity.](diagrams/software-factory/core-erd.png)](diagrams/software-factory/core-erd.png)

In the schema, `Record` is the graph node and `Reference` is its directed edge. The field guide follows the same example through every ERD column. It also compares the current table names with graph and event-store terminology. [21 fields with examples](software-factory-model-reference.md#field-guide) · [Entity names and proposed changes](software-factory-model-reference.md#names-in-the-erd)

### Follow one edge

Start at the highlighted `cites` arrow across the top. It connects `assessment-2` to `evidence-4`. The **Reference** table on the right shows the actual shape of that edge. Its source is the assessment, its role is `cites`, its ordinal is `0` for the first citation, and its target is the interpretation. Both endpoints are **Record** IDs. Follow the interpretation's `observation` link and then the observation's `source` link to recover the Teams message revision.

The interpretation gets a node of its own because the assessment needs to cite a particular reading of the message. The same interpretation also links to the claim, the interpreter and the stance they took. Another reader can dispute the claim and give a later decision a different interpretation to cite. [Example records and reference roles](software-factory-model-reference.md#from-message-to-decision)

### Why the other tables exist

| Table | Question it answers | Example |
| --- | --- | --- |
| **Project** | Who owns this history? | Engineering owns run 42. Current access rules govern who can read the run and the sources it cites. |
| **Stream** | Which records share a continuing identity, and in what order did the factory append them? | One stream holds the revisions of Engineering's delivery workflow. Another holds the events of run 42. Causal links identify which visit a transition consumed. |
| **Key** | Have we committed this request before? | In run 42, the key for completing visit 5 identifies one command record. A retry can find that command. Provider evidence establishes whether an external action took effect. |

The workflow definition has a different lifetime from a run. A project publishes its step graph as one **Record**. Step names and routes are local to that revision and live in its value. The run pins the definition and records each actual visit separately. If an author changes a route while run 42 is waiting, the factory can still interpret the visit using the revision the run selected.

### Choosing a database

A relational store can reserve a scoped key and append a decision, its citations and its command in one transaction. The five tables let a team publish a new evidence type or workflow without migrating the shared schema. The cost shows up when following long chains through the same reference table and when validating what each role permits. A foreign key establishes that the cited record exists. The factory must check that the cited approval concerns the revision this visit expects.

A native graph database could represent the same interpretation as a node and its citations as relationships. Its query language could express a question such as "Which decisions relied on this message revision?" as a path through the graph. It would still need to preserve exact revision identities, check access on the path and reserve a completion key under concurrent writes. To choose a store, compare that provenance query and a race between two attempts to complete the same visit on representative data. We have exercised the relational representation in a fixture. We have no comparative benchmark for either workload. [Editable ERD](diagrams/software-factory/core-erd.svg) · [Full schema](software-factory-model.dbml) · [Write guarantees](software-factory-model-reference.md#consistency-at-the-write-boundary) · [Research behind the model](research/software-factory-model-provenance.md)
