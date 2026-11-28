# Workflow domain model

A **Workflow** is a procedure with a continuing identity. A **WorkflowRevision** is one authored graph of that procedure. A **WorkflowRun** is one execution of a published revision for a particular brief. Delivery can have revision 4 in draft, revision 3 selected for new work and a run still executing revision 2 at the same time.

![Workflow revisions own step definitions and transition rules. A run pins its activation and revision. Each visit realizes one step and each transition occurrence realizes one rule in that revision.](diagrams/software-factory/workflow-domain.svg)

## Entities and relationships

| Entity | Identity | Data and relationships it owns |
| --- | --- | --- |
| **Workflow** | Workflow ID | Owning project and name. One workflow can have many revisions. Other projects can adopt an authorized published revision. |
| **WorkflowRevision** | Revision ID, unique revision key within the workflow | Parent workflow, authored steps and rules, entry and completion criteria, publication state. Editing a published procedure creates another revision. |
| **StepDefinition** | Revision ID and step key | Operation such as wait or invoke, input and outcome contracts. An invoke step names a capability role that the project release binds to a provider. |
| **TransitionRule** | Revision ID and rule key | Input and output step keys, guard and required action when applicable. All endpoints belong to the same revision. Multiple inputs can express a join and multiple outputs a fork. |
| **ProjectRelease** | Release ID | Routes each configured work kind to a published workflow revision and pins the required provider bindings. |
| **ProjectActivation** | Activation ID | Selects one release for a project. The project can activate an older release again. Each selection has its own identity and time. |
| **WorkflowRun** | Run ID | Pins the activation, selected revision and brief at admission. Owns the history of its visits, transition occurrences and final outcome. |
| **StepVisit** | Visit ID | Belongs to one run and identifies one step in its pinned revision. Carries the expected subject and the occurrence that opened it, or the initial admission. Several visits can realize the same step. |
| **TransitionOccurrence** | Occurrence ID | Records one firing of one rule in one run, its authorizing decision when required, and the exact visits consumed and opened. A consumed visit can support one committed advancement. |
| **RunAdmission** | One admission per run | Captures who requested the work, the selected activation, brief and workflow revision. Commits together with the start command so retries can recover the same run. |
| **RunClosure** | At most one closure per run | Proposed terminal fact. Records the outcome, time and cause, such as the firing that satisfied the completion rule or the confirmed cancellation command. |

A rule can name `review` as an input. A firing must identify *which* review visit supplied that input. This matters when iterations overlap or branches join. The core checks that the selected visits are live, belong to the run and satisfy the rule's input and correlation conditions. The runtime records the confirmed firing.

## Lifecycle

These state names are a proposed domain vocabulary. Project activation already supplies the selection boundary. Entry and terminal criteria are explicit design choices here. They need a concrete encoding in the authoring format.

| Owner | Lifecycle and transitions |
| --- | --- |
| **Workflow and revision** | Creating a workflow gives it a stable ID. A draft revision can be edited or discarded. Publication validates the step keys, rule endpoints, entry, completion criteria and referenced contracts, then freezes that revision. A later edit starts a new draft. |
| **Project selection** | A prepared release becomes current when the project records an activation. A later activation can select a different revision for new runs. Removing the route from the next active release retires that workflow for new work in this project. Earlier runs retain their pins. |
| **Run** | `admitted → active → succeeded / failed / cancelled`. Starting the run opens the entry visit or visits. It stays active while its branches execute or wait. Success requires the declared completion criteria and settled required branches. A terminal failure or confirmed cancellation can also close a run, including a cancellation before start. Its closure keeps the reason. |
| **Visit** | Admission or a firing opens it. It can wait for input, a decision or a provider. Recording approval can authorize advancement while the visit is still open. A confirmed firing consumes it. Ending a run accounts for outstanding visits and fences late completions. |
| **Operation and attempt** | An invoke visit requests an **Operation** with a stable key. Each **Attempt** has a fresh ID and identifies the visit, operation and bound provider. A lost response leaves the effect unresolved. A retry or receipt lookup uses the original operation key. |

**Waiting is scoped to a visit.** If Security is waiting for an owner while Engineering is still running a check, both visits are open and the run can make progress. The workspace derives “waiting” for the whole run when all its remaining work is blocked. A failed attempt can still lead to a successful run under the workflow's retry rule.

## One lifecycle in Delivery

Delivery publishes revision 3 with a `review` step, a `release` step and an `approved` rule between them. An activation selects a release that routes requests to revision 3. Jim's brief for B starts run 42, which opens review visit 5. Its **Decision** identifies that visit, the expected revision, the acting reviewer and their grant. An **Assessment** on the decision cites the exact evidence interpretation. The core checks all of these before accepting approval.

A worker resumes run 42. One **TransitionOccurrence** consumes visit 5 under the `approved` rule and opens a new release visit. If the publisher loses its reply, the worker reconciles the same operation. When the receipt confirms B was published and the last required branch has settled, the proposed **RunClosure** records success.

Suppose revision 4 adds a rework path. A new run under revision 4 can return to the same `review` step on that path. Each arrival opens a new visit with its own decision history. Run 42 stays explainable under revision 3. [Follow the review and its evidence](workflow-plugins.md)

## Persistence

The application can expose these entities directly. A workflow history and a run history each have a stream. A published revision stores its step and rule entities together, addressed by revision and local key. Decisions, visits, firings and receipts have their own record IDs and references. A scoped reservation enforces one accepted completion per visit across concurrent workers. [Definition format and storage guarantees](software-factory-model-reference.md#definition-format)
