# Workflow domain model

A **Workflow** is a procedure with a continuing identity. A **WorkflowRevision** is one authored graph of that procedure. A **WorkflowRun** is one execution of a published revision for a particular brief. Delivery can have revision 4 in draft, revision 3 selected for new work and a run still executing revision 2 at the same time.

![Workflow revisions own step definitions and transition rules. A run pins its activation and revision. Each visit realizes one step and each transition occurrence realizes one rule in that revision.](diagrams/workflow-domain.svg)

## Placement in the five core entities

Delivery is a `Project`, which is the project declaration that opens Delivery's own stream. Its workflow and each run have distinct `Stream` identities. A `Record` is an immutable revision or occurrence in one stream. Its `type_id` pins the type revision that defines its schema. A `Reference` connects that record to an exact target record under a named relation. A `Hold` gives one record exclusive use of a key scoped to that record's stream. These are the five entities. A project is a record, so the [core schema](model.dbml) has a table for each of the other four.

### What publication writes

Publication appends one typed record after the checks in [Authoring and publication](#authoring-and-publication). This is the storage representation for Delivery's revision 3. The short IDs stand for exact record IDs. The rule's `inputs` and `outputs` address step keys inside this revision. Each relation that the rule or an invoke step uses resolves through a separate reference row. The workflow type's `uses.*` relation family admits these relations. [Relation rules](records.md#relation-rules)

```text
Project  delivery
└─ Stream  workflows/release
   └─ Record  wf-3   type_id = workflow-type-v1
      value.steps.review       = {operation: wait}
      value.steps.release      = {operation: invoke, contractRelation: uses.publish}
      value.rules.approved     = {inputs: [review], outputs: [release],
                                  requiredAction: approve,
                                  when: {predicateRelation: uses.approval,
                                         stanceRelation: uses.support, subject: expected}}

Reference.source_id   relation        ordinal   target_id
wf-3                  uses.publish       0      publish-capability-v2
wf-3                  uses.approval      0      owner-approved-v1
wf-3                  uses.support       0      supports-v1
```

| What the author or project defines | Placement in the core model |
| --- | --- |
| **Workflow and revisions** | The definition `Stream.id` identifies the continuing workflow. Each saved draft is a snapshot record in that stream and can be incomplete. Publication appends an immutable `WorkflowRevision` record after the whole graph passes validation. Admission pins the exact published revision. |
| **Steps, routing and branching** | Each `StepDefinition` occupies a keyed member of `Record.value.steps`. Each `TransitionRule` occupies a keyed member of `value.rules`. Sequences, branches, loops, forks and joins use local input/output step keys and conditions. The correlation conditions that joins need are open. [#6](https://github.com/JimLundin/orchestra/issues/6) Their identity is the owning revision plus the local key. |
| **Entry, completion, waits and retries** | Workflow-local entry and completion criteria belong in the revision value. Conditions for resuming a wait, timeouts and retry limits belong on the step or rule that uses them. A reusable policy has its own typed revision record reached by a named reference. Entry, completion, timeouts and retries are open. [#6](https://github.com/JimLundin/orchestra/issues/6) |
| **Predicates, capabilities and parameters** | A literal threshold or expression lives in `Record.value`. A reusable predicate, stance, capability or input schema has a typed revision `Record`. A predicate's record is a property. The workflow refers to each by relation. [Properties](records.md#reference) The brief supplies the values or subject references for a particular run. |
| **Release, provider binding and activation** | A `ProjectRelease` is a typed `Record`. Its `route` references select route records, and the route for work kind `request` references `wf-3`. Its binding references select binding records that pin capability, provider revision and configuration. It also references one vocabulary snapshot. A `ProjectActivation` is a record in the project's activation stream pointing to that release. The newest committed activation governs new admissions. How admission reads the newest activation is open. [#7](https://github.com/JimLundin/orchestra/issues/7) |
| **Event that starts work** | The event trigger is open. [#6](https://github.com/JimLundin/orchestra/issues/6) In the proposed trigger design, the release references a versioned trigger binding. Its value contains the event match and brief mapping. Named references identify its source configuration and acting identity. An arriving delivery is a separate occurrence. The actor needs a current start grant for it to cause admission. |

The type revision declares legal value fields and relations. Its schema is admitted under a pinned JSON Schema dialect and Orchestra profile. At publication, the core checks the graph, including that each rule endpoint names a step in the same revision. The core supplies the behavior of `wait`, `invoke` and rule evaluation. A plugin supplies the provider that the release binds to each capability. [Authoring profile and validation](#authoring-and-publication)

### What execution writes

| What happens | Placement in the core model |
| --- | --- |
| **Run starts** | `WorkflowRun` is a new stream such as `runs/42`. Its first `Record`, the admission, pins the activation, brief, workflow revision and vocabulary snapshot with `Reference` rows. The start command commits with admission. |
| **A step opens or waits** | Each `StepVisit` is a new run record. Its value carries the local step key. The run's pinned definition resolves `review`, and a reference on the visit identifies the expected candidate B. A pending question and a later reply can be correlated to this exact visit. |
| **A rule fires** | Each `TransitionOccurrence` is a run record with the local rule key in its value. Its `consumes` references identify the input visits. A governed firing also references its authorizing decision. Each new output visit's `openedBy` reference points back to that firing. Two visits to the same step therefore have distinct identities. |
| **A reviewer decides using evidence** | Decision and assessment are typed records. The decision references the visit, subject, reviewer, grant and assessment. The assessment's `cites` reference targets an interpretation, which references its claim, observation, stance and interpreter. Evidence can live in another authorized stream. |
| **A provider is called or retried** | The operation, each attempt and the provider's receipt have distinct record IDs. Attempts refer to their operation, visit and bound provider. The operation record lives in the target's stream and holds the stable operation key there, so successor runs reach the original operation. [Workflow runtime contract](records.md#workflow-runtime-contract) |
| **A visit completes or a run ends** | A completion command can hold `(runs/42, complete-visit, visit-5)` with the command as `record_id`. The proposed `RunClosure` is a terminal run record carrying the outcome in its value and a reference to its cause. In that proposal, a run-scoped closure hold enforces one terminal outcome. Run closure is open. [#6](https://github.com/JimLundin/orchestra/issues/6) The application derives run and visit status from committed occurrences, and how it reads them is open. [#7](https://github.com/JimLundin/orchestra/issues/7) |

For B, `wf-3.value.rules.approved` describes the permitted route. Visit 5 can still be waiting at `review` after the reviewer has authorized advancement. The application can display **approved, awaiting transition**. Only the confirmed occurrence consumes visit 5 and accounts for the release visit opening. [Workflow runtime and write guarantees](records.md#workflow-runtime-contract)

A rule can name `review` as an input. A firing must identify *which* review visit supplied that input. This matters when iterations overlap or branches join. The core checks that the selected visits are live, belong to the run and satisfy the rule's input and correlation conditions. The shell commits the confirmed firing.

## Lifecycle

These state names are a proposed domain vocabulary. Project activation already supplies the selection boundary. Entry and completion criteria have no encoding in the authoring format yet and are open. [#6](https://github.com/JimLundin/orchestra/issues/6)

| Owner | Lifecycle and transitions |
| --- | --- |
| **Workflow and revision** | Creating a workflow gives it a stable ID. A draft revision can be edited or discarded. Publication validates the step keys, rule endpoints, entry, completion criteria and referenced capabilities, then freezes that revision. A later edit starts a new draft. |
| **Project selection** | A prepared release becomes current when the project records an activation. A later activation can select a different revision for new runs. Removing the route from the next active release retires that workflow for new work in this project. Earlier runs retain their pins. |
| **Run** | `admitted → active → succeeded / failed / cancelled`. Starting the run opens the entry visit or visits. It stays active while its branches execute or wait. Success requires the declared completion criteria and settled required branches. A terminal failure or confirmed cancellation can also close a run, including a cancellation before start. Its closure keeps the reason. |
| **Visit** | Admission or a firing opens it. It can wait for input, a decision or a provider. Recording approval can authorize advancement while the visit is still open. A confirmed firing consumes it. Ending a run accounts for outstanding visits and fences late completions. |
| **Operation and attempt** | An invoke visit requests an **Operation** with a stable key. Each **Attempt** has a fresh ID and identifies the visit, operation and bound provider. A lost response leaves the effect unresolved. A retry or receipt lookup uses the original operation key. |

**Waiting is scoped to a visit.** If Security is waiting for an owner while Engineering is still running a check, both visits are open and the run can make progress. The workspace derives "waiting" for the whole run when all its remaining work is blocked. A failed attempt can still lead to a successful run under the workflow's retry rule.

**A step can open more than once.** Suppose revision 4 adds a rework path. A new run under revision 4 can return to the same `review` step on that path. Each arrival opens a new visit with its own decision history. Run 42 stays explainable under revision 3.

## Authoring and publication

The browser builder and agent tools submit the same typed edits. Each saved edit preserves local references and names the draft revision its author saw. A valid edit can leave a draft incomplete. A stale revision or a reference to an unknown step fails the edit as a unit and returns a refusal report that names the field that needs repair. [Refusal reports](records.md#refusal-reports) Publishing resolves the complete graph, including entry and completion criteria, capability bindings and the actor's permissions.

The serialized workflow is JSON, and a JSON import passes the same publication checks as a draft. Profile v1 pins JSON Schema Draft 2020-12 and admits a restricted set of keywords and acyclic local references. The schema checks each step's shape. Graph validation checks local step keys and relation keys. Publication then resolves the external record types and current authority. A published type keeps its schema dialect and profile. [Authoring profile](examples/workflow-authoring/schema-profile-v1.json) · [Workflow schema](examples/workflow-authoring/workflow-v1.schema.json) · [Release fixture](examples/workflow-authoring/release.json)

The TypeScript publication check is the one checker. The schema, the profile and the release fixture are its inputs. The same check publishes a vocabulary proposal's types, properties and checks. [Review and publication](vocabulary.md#review-and-publication)

## Admission and triggers

Each project has an activation stream. Its newest committed activation selects a prepared release. The release maps the brief's work kind to an exact workflow revision through one of its routes. Each route names a work kind and references one workflow revision. Missing routes prevent admission. The admission transaction reads a consistent activation and writes the run's first record and start command. The first record pins the activation, brief and workflow, and the vocabulary snapshot that the release references. The run writes records only under the type, property and check revisions that its snapshot lists. A new snapshot reaches the project with its next release, so a run admitted earlier keeps writing under its pinned snapshot. [Vocabulary snapshots](vocabulary.md#snapshots-and-retirement) A run can reference an authorized workflow published in another project.

If work has a selected current brief, record the selection. The newest draft need not be the selected brief. Restoring a previous configuration for future runs appends an activation.

Changing a live run's procedure creates a successor run that refers to the predecessor and the authorizing decision. Previous references remain exact. A project may declare an upgrade path between two exact revisions. An upgrade path with conditions, or one the project can withdraw, is a typed record with `from` and `to` references. An authorized handoff to a successor run can cite that upgrade path and its predecessor. Reconcile pending external operations under their original keys before handoff. Publishing a revision leaves already-admitted runs pinned to their previous one.

A person, named agent or plugin acting under a start grant can submit a brief through the admission command. Evidence intake has its own grant. In the walkthrough the browser starts the run and the connector submits the evidence.

**Proposed event trigger.** The event trigger is open. [#6](https://github.com/JimLundin/orchestra/issues/6) A project can include a trigger binding in a release. For example, a binding maps a Teams review request on an approved connection to a brief of kind `request`, with the candidate revision as its subject and the source observation as its origin. The connector submits the delivery once through the core's intake command. The shell evaluates the binding under a named actor's current authority. A match requests ordinary admission through the project's work-kind route. With no matching binding, the observation remains available to authorized readers.

Persist the delivery and pending trigger evaluation together. For a start, evaluate the binding and admit the run against the same activation in one transaction. Append the delivery to the connection's stream, where it holds the delivery identity and logical trigger. Record which activation was evaluated even if no binding matched. Redelivery then recovers the recorded outcome across release changes. An expected reply uses the correlation recorded by the waiting run to signal its exact question or visit under its pinned workflow. Recheck the actor's grant, expected revision and open visit before accepting the signal. A duplicate or late reply can retain its source history without advancing the visit again.
