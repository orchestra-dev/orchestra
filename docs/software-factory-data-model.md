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

The five tables below are a candidate storage model for both graphs. A stream identifies a history. A record gives one revision or occurrence an immutable identity. A reference names the role of another record, such as the visit a decision concerns or the interpretation its assessment cites.

[![Five-table ERD. Project owns Stream, Stream orders Record, Reference connects a record to a target record, and Key binds a scoped external or retry identity to a record.](diagrams/software-factory/core-erd.png)](diagrams/software-factory/core-erd.png)

| Table | What one row means |
| --- | --- |
| **Project** | An ownership and access boundary, such as Engineering or Procurement. |
| **Stream** | A stable, named history within a project, such as the revisions of one workflow, the captures of a Teams message, or the events of one run. |
| **Record** | One immutable revision or occurrence at a position in a stream. Its type is itself an exact record, so the meaning of an old result can be recovered. |
| **Reference** | One named connection from a record to an exact target record. A decision can cite several interpretations, and several decisions can use the same interpretation. |
| **Key** | A name reserved for one record within a scope. The project can recognize the same requested publication across runs, and a connector can recognize a redelivered message. |

The diagram's **Interpretation** is a record of type `evidence`. The **Decision** is a record in the run stream. Its assessment cites that evidence through a named reference.

The database enforces foreign keys, stream positions and scoped uniqueness. A foreign key can point to a real approval about revision A while a visit expects B. The factory must follow the citation and check the subject before it accepts the decision. That requirement applies to any storage design. A dedicated constraint or table is warranted if a guarantee cannot be enforced reliably at the write boundary. [Editable vector ERD](diagrams/software-factory/core-erd.svg) · [Full schema](software-factory-model.dbml) · [Write guarantees](software-factory-model-reference.md#consistency-at-the-write-boundary) · [Research behind the model](research/software-factory-model-provenance.md)
