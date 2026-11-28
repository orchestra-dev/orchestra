# Workflow domain model

A **Workflow** is a procedure with a continuing identity. A **WorkflowRevision** is one authored graph of that procedure. A **WorkflowRun** is one execution of a published revision for a particular brief. Delivery can have revision 4 in draft, revision 3 selected for new work and a run still executing revision 2 at the same time.

![Workflow revisions own step definitions and transition rules. A run pins its activation and revision. Each visit realizes one step and each transition occurrence realizes one rule in that revision.](diagrams/software-factory/workflow-domain.svg)

## Placement in the five core entities

Delivery is a `Project`. Its workflow and each run have distinct `Stream` identities. A `Record` is an immutable revision or occurrence in one stream. Its `type_id` pins the record that defines its schema. A `Reference` connects that record to an exact target record in a named role. A `Reservation` gives one record exclusive use of a key scoped to a stream. These are the five entities in the [core schema](software-factory-model.dbml).

### What publication writes

The browser builder and the agent compose a draft through typed edits. Each saved edit preserves local references. Publication checks the complete workflow. A JSON import passes through the same publication checks. This is the storage representation for Delivery's revision 3. The short IDs stand for exact record or stream IDs. The rule's `inputs` and `outputs` address step keys inside this revision. Each role used by the rule or an invoke step resolves through a separate reference row. [Draft edits and publication](software-factory-model-reference.md#how-people-and-agents-compose-a-workflow)

```text
Project  delivery
└─ Stream  workflows/release
   └─ Record  wf-3   type_id = workflow-type-v1
      value.steps.review       = {operation: wait}
      value.steps.release      = {operation: invoke, contract_role: publish}
      value.rules.approved     = {inputs: [review], outputs: [release],
                                  required_action: approve,
                                  when: {predicate_role: approval,
                                         stance_role: support, subject: expected}}

Reference.record_id   role       ordinal   target_id
wf-3                  publish       0      publish-capability-v2
wf-3                  approval      0      owner-approved-v1
wf-3                  support       0      supports-v1
```

| What the author or project defines | Placement in the core model |
| --- | --- |
| **Workflow and revisions** | The definition `Stream.id` identifies the continuing workflow. Each saved draft is a snapshot record in that stream and can be incomplete. Publication appends an immutable `WorkflowRevision` record after the whole graph passes validation. Admission pins the exact published record ID. |
| **Steps, routing and branching** | Each `StepDefinition` occupies a keyed member of `Record.value.steps`. Each `TransitionRule` occupies a keyed member of `value.rules`. Sequences, branches, loops, forks and joins use local input/output step keys and conditions. Their identity is the owning revision plus the local key. |
| **Entry, completion, waits and retries** | Workflow-local entry and completion criteria belong in the revision value. Conditions for resuming a wait, timeouts and retry limits belong on the step or rule that uses them. A reusable policy has its own typed revision record reached by a named reference. The exact entry, terminal and timing field names remain proposed. |
| **Predicates, capabilities and parameters** | A literal threshold or expression lives in `Record.value`. A reusable predicate, stance, capability contract or input schema has a typed revision `Record`. The workflow refers to it by role. The brief supplies the values or subject references for a particular run. |
| **Release, provider binding and activation** | A `ProjectRelease` is a typed `Record`. Its `route.request` reference targets `wf-3`. Its binding references select binding records that pin contract, provider revision and configuration. A `ProjectActivation` is a record in the project's activation stream pointing to that release. The newest committed activation governs new admissions. |
| **Event that starts work** | In the proposed trigger design, the release references a versioned trigger binding. Its value contains the event match and brief mapping. Named references identify its source configuration and acting identity. An arriving delivery is a separate occurrence. The actor needs a current start grant for it to cause admission. |

The type record declares legal fields and reference roles. Its schema is admitted under a pinned JSON Schema dialect and Orchestra profile. The workflow publisher then checks the graph, including that each rule endpoint names a step in the same revision. The interpreter supplies the behavior of `wait`, `invoke` and rule evaluation. A plugin implements the bound capability through Orchestra's contract. [Authoring profile and validation](software-factory-model-reference.md#definition-format)

### What execution writes

| What happens | Placement in the core model |
| --- | --- |
| **Run starts** | `WorkflowRun` is a new stream such as `runs/42`. Its first `Record`, the admission, pins the activation, brief and workflow revision with `Reference` rows. The start command commits with admission. |
| **A step opens or waits** | Each `StepVisit` is a new run record. Its value carries the local step key. The run's pinned definition resolves `review`, and a reference on the visit identifies the expected candidate B. A pending question and a later reply can be correlated to this exact visit. |
| **A rule fires** | Each `TransitionOccurrence` is a run record with the local rule key in its value. Its `consumes` references identify the input visits. A governed firing also references its authorizing decision. Each new output visit's `opened_by` reference points back to that firing. Two visits to the same step therefore have distinct identities. |
| **A reviewer decides using evidence** | Decision and assessment are typed records. The decision references the visit, subject, reviewer, grant and assessment. The assessment's `cites` reference targets an evidence interpretation, which references its claim, observation, stance and interpreter. Evidence can live in another authorized stream. |
| **A provider is called or retried** | The operation, each attempt and the provider's receipt have distinct record IDs. Attempts refer to their operation, visit and bound provider. A `Reservation(scope_id, namespace, value)` associates the stable operation key with the original operation record. Its scope can be a shared project stream when successor runs must find it. |
| **A visit completes or a run ends** | A completion command can reserve `(runs/42, complete-visit, visit-5)` with the command as `record_id`. The proposed `RunClosure` is a terminal run record carrying the outcome in its value and a reference to its cause. A run-scoped closure reservation could enforce one terminal outcome. The application derives run and visit status from committed occurrences. |

For B, `wf-3.value.rules.approved` describes the permitted route. Visit 5 can still be waiting at `review` after the reviewer has authorized advancement. The application can display **approved, awaiting transition**. Only the confirmed occurrence consumes visit 5 and accounts for the release visit opening. [Runtime and write guarantees](software-factory-model-reference.md#runtime-contract)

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

A project can declare which transitions between revisions it permits. OpenShift, PostgreSQL and Camunda document how conditional updates, indirect routes and pending work affect that decision. [Allowed transitions between revisions](research/version-transitions.md)
