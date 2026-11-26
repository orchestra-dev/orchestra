# Software factory architecture and data model

[Open the architecture and ERD together (two-page PDF)](diagrams/software-factory/software-factory-diagrams.pdf)

## Architecture

A project publishes a **Release** containing its workflow, skills and policy bindings. When the factory admits a **Run**, it pins the release through its activation. The workflow can ask for evidence. A scoped connector can read a source directly or accept a delivery. A reply in Teams, an Outlook message and a verification result can all supply observations about the same change.

[![Release rules and source evidence meet at the decision handler. The runtime reports visit history and the worker returns the publication receipt.](diagrams/software-factory/architecture.png)](diagrams/software-factory/architecture.png)

The two graphs meet at a **Decision**. Follow the execution graph to see which visit the owner authorized and whether it advanced. Follow the citations to see what the owner approved and which source supports that interpretation. The runtime can share the factory process or run behind a service boundary. The contract covers preparing a release, starting a run, inspecting or signaling a visit, and reading its history. [Runtime and deployment contract](software-factory-model-reference.md#runtime-contract)

## Core data model

[![Crow's-foot ERD with fifteen one-word entities. A release and activation lead to a run. A decision connects an exact visit to assessments and their evidence. An operation has worker attempts.](diagrams/software-factory/core-erd.png)](diagrams/software-factory/core-erd.png)

The short vocabulary is **Workflow**, **Run**, **Visit** and **Decision** for execution, and **Observation**, **Claim** and **Evidence** for knowledge. A decision joins the two through its citations. Consider an owner who replies "approved" while a review waits for spec B.

1. **Snapshot** identifies the exact version of the message. **Observation** records its relevant passage. **Claim** says the owner approved spec B. **Evidence** records who interpreted that passage as supporting that claim.
2. **Decision** names the grant, rule and target snapshot for B. An **Assessment** records whether the criterion was met. A **Citation** links it to the evidence used at the time.
3. A **Command** addresses the waiting **Visit**. Once the runtime reports that the visit advanced, the factory records the **Transition**. If a worker then publishes B and loses the reply, a second **Attempt** can look up the receipt for the same **Operation**.

The ERD shows 15 of the 41 tables. The remaining tables cover details such as who held the grant, which version of the brief the run followed and how to compare two releases on a benchmark. The full vocabulary uses one word per table. A workflow row represents one immutable revision. A brief represents one version of an item's intent. A snapshot represents one version of a subject, including a source object or the candidate under review. [Full schema](software-factory-model.dbml) · [Record definitions](software-factory-model-reference.md#record-definitions)

The research supports behaviors such as invalidating a review when its brief changes and recovering a publication receipt after a lost reply. The table boundaries, names and keys are our design. The audit traces every original entity to a source, explains the local design choice, and identifies what still needs validation. [Entity provenance audit](research/software-factory-model-provenance.md) · [Simplifications and retained relationships](software-factory-model-reference.md#where-the-model-got-smaller)
