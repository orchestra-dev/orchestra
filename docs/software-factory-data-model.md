# Software factory architecture and data model

[Open the architecture and ERD together (two-page PDF)](diagrams/software-factory/software-factory-diagrams.pdf)

## Architecture

A project publishes a **Release** that pins the workflow and policy for each kind of work it accepts. When the factory admits a **Run**, it pins the release through its activation. The workflow can ask for evidence. A scoped connector can read a source directly or accept a delivery. A reply in Teams, an Outlook message and a verification result can all supply observations about the same change.

[![Release rules and source evidence meet at the decision handler. The runtime reports visit history and the worker returns the publication receipt.](diagrams/software-factory/architecture.png)](diagrams/software-factory/architecture.png)

The two graphs meet at a **Decision**. Follow the execution graph to see which visit the owner authorized and whether it advanced. Follow the citations to see what the owner approved and which source supports that interpretation. The runtime can share the factory process or run behind a service boundary. The contract covers preparing a release, starting a run, inspecting or signaling a visit, and reading its history. [Runtime and deployment contract](software-factory-model-reference.md#runtime-contract)

## Where a workflow lives

A workflow lives in **Definition**. Each row has an owner, kind, key, revision, pinned schema and immutable body. Engineering's `delivery@3` has kind `workflow`. Its body contains keyed steps and rules, including the input and output steps for each rule. A visit records the step key within the workflow revision pinned by its run. A second arrival at the same step creates a new visit.

The same catalog holds skills, capability contracts and knowledge vocabulary. For example, Procurement can declare a supplier-verification observation with a registry number and check date. Its approval rule can require that observation for the supplier under review. The citation records the exact interpretation of the registry report used for the decision. A team can publish a new subject type, claim predicate or evidence stance and use it in its workflow. The knowledge graph retains the exact vocabulary revisions it used. The factory needs an implementation for each executable operation, such as waiting for a reply or invoking a provider. Teams compose those operations in their definitions. [Definition format and validation](software-factory-model-reference.md#definition-format)

Suppose Engineering and Procurement each administer their own processes. Give each a **Project**. Both can accept work with the kind `request`.

| Project | Workflow selected for a request | Steps defined by that workflow |
| --- | --- | --- |
| Engineering | `delivery@3` | Specify the change, implement it, review it, release it |
| Procurement | `onboarding@2` | Collect supplier documents, verify the supplier, approve onboarding |

An item belongs to its project. When a brief for that item arrives, admission reads the project's active release and looks up the brief's `work_kind` in the manifest. For an Engineering request, it writes a `Run` with the ID of `delivery@3`, the activation ID and the brief ID. A Procurement request follows the same lookup and pins `onboarding@2`. Each `Visit` identifies a step in the pinned workflow. If Engineering activates a release selecting `delivery@4`, its next request gets revision 4. Its existing run continues on revision 3.

A project can select several workflows by using different work kinds in one release. Two projects can also select the same published revision and supply their own policies. `Project` scopes configuration and work. Team membership would be a separate concern if the factory later needs to model it. [Selection and validation rules](software-factory-model-reference.md#workflow-selection)

A check used only during delivery can be a step in the delivery workflow. To score patches independently or repeat the check against saved outputs, Engineering can publish `score@1` with one step that applies a pinned rubric to the input snapshot on a brief. Its run produces an `Observation`, for example “4 of 5 acceptance checks passed” for a specific patch. If the delivery workflow requires all five, its review stays open. Procurement can define a different rubric and acceptance rule on the same factory. [Scoring as a workflow](software-factory-model-reference.md#scoring-as-a-workflow)

## Data model

[![All 28 entities in a crow's-foot ERD. The top rows show the versioned Definition, the release selecting it, and the run, visits and transitions that used it. A dashed line marks the release manifest's workflow selection.](diagrams/software-factory/core-erd.png)](diagrams/software-factory/core-erd.png)

The top row shows the definition. Follow **Definition** to **Run**. A **Visit** records an arrival at a step in that definition, and a **Transition** records the firing of a rule. Solid lines show selected foreign-key relationships. The dashed line shows a reference inside the release manifest that the factory validates at publication. [Zoomable PDF](diagrams/software-factory/software-factory-diagrams.pdf) · [Every column and foreign key](software-factory-model.dbml)

Read a run through its **Definition**, **Visit** and **Decision**. Read the supporting knowledge through **Observation**, **Claim** and **Evidence**. A decision joins the two through its citations. Consider an owner who replies "approved" while a review waits for spec B.

1. **Snapshot** identifies the exact version of the message. **Observation** records its relevant passage. **Claim** says the owner approved spec B. **Evidence** records who interpreted that passage as supporting that claim.
2. **Decision** names the grant, rule and target snapshot for B. An **Assessment** records whether the criterion was met. A **Citation** links it to the evidence used at the time.
3. A **Command** addresses the waiting **Visit**. Once the runtime reports that the visit advanced, the factory records the **Transition**. If a worker then publishes B and loses the reply, a second **Attempt** can look up the receipt for the same **Operation**.

The research supports behaviors such as invalidating a review when its brief changes and recovering a publication receipt after a lost reply. The table boundaries, names and keys are our design. The audit traces every original entity to a source, explains the local design choice, and identifies what still needs validation. [Entity provenance audit](research/software-factory-model-provenance.md) · [Simplifications and retained relationships](software-factory-model-reference.md#where-the-model-got-smaller)
