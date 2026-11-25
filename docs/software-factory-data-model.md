# Software factory architecture and data model

Proposed logical design, 25 November 2026

A project defines what counts as an acceptable outcome. The factory records which procedure a run followed, what people and tools observed, and who authorized the next action. The model gives independent identities to a work item, a run, a piece of evidence and a decision. One item can take several runs, and one observation can inform several decisions. The companion DBML file specifies the records, keys and relationships in full. [Logical schema](software-factory-model.dbml) · [Factory foundations](software-factory-foundations.md)

## Architecture

```mermaid
flowchart TB
    People["People and project signals"] -->|intent, answers and approvals| Controller
    Author["Project authors"] -->|publish validated data| Definitions["Definition releases<br/>work kinds, workflows, policies and bindings"]
    Definitions -->|activate for new runs| Controller
    subgraph Core["Factory"]
        Controller["Workflow controller"]
        Execution[("Execution state graph<br/>visits, transitions, decisions and operations")]
        Knowledge[("Knowledge graph<br/>subjects, questions, claims and observations")]
        Dispatch["Capability dispatcher"]
        Intake["Evidence intake"]
        Controller -->|record decision and transition| Execution
        Knowledge -->|evidence visible for this decision| Controller
        Execution -->|committed operation| Dispatch
        Intake -->|record source and observation| Knowledge
        Intake -->|wake a waiting run| Controller
    end
    Definitions -->|declared capability bindings| Dispatch
    Dispatch -->|authorized request| Providers["Source readers, workers, verifiers and delivery tools"]
    Providers -->|results and external receipts| Intake
    Providers <-->|read, observe or act| Systems["Project systems and environments"]
```

The controller owns progression. Providers report outcomes. A verifier can report that a candidate passed a check, and a delivery provider can report that an environment accepted a rollout. The project workflow defines what each observation permits. An external signal can also enter through evidence intake and open a question before there is a run. A wakeup asks the controller to examine durable evidence again.

The application release supplies the interpreter and installed providers. A project definition release supplies the data they interpret. Several projects can activate different definitions on the same deployment. A run resolves its workflow, policy selections and declared bindings from the activation it pinned when admitted. Live credentials and grants determine whether any particular read or action can proceed. [Process definition example](software-factory-foundations.md#processes-and-policy-as-data)

For an initial implementation I would keep the factory records in one transactional relational database, with large artifacts in access-controlled storage. This allows one commit to record a decision, its citations, the transition it authorized and any operation it requested. The diagram shows ownership and information flow. The controller, dispatcher and intake can be modules in one application.

## Relationships at a glance

The first diagram follows an actual run. A **visit** is one arrival at a workflow step. A **transition** connects the visits it consumes to the visits it opens. Revisiting a step after repair creates a new visit. In both diagrams a circle means optional, a bar means one and a fork means many.

```mermaid
erDiagram
    Project ||--o{ WorkItem : owns
    Project ||--o{ DefinitionRelease : publishes
    DefinitionRelease ||--o{ DefinitionActivation : selected
    DefinitionActivation ||--o{ Run : admits
    WorkItem ||--|{ WorkRevision : revises
    WorkRevision ||--o{ Run : starts
    WorkflowRevision ||--o{ Run : governs
    WorkflowRevision ||--|{ StepDefinition : contains
    WorkflowRevision ||--|{ TransitionRule : contains
    Run ||--o{ StepVisit : enters
    Run ||--o{ Transition : records
    StepDefinition ||--o{ StepVisit : defines
    TransitionRule ||--o{ Transition : fires
    Transition ||--o{ StepVisit : opens
    Transition |o--o{ StepVisit : consumes
    Decision |o--|| Transition : authorizes
    StepVisit ||--o{ Operation : requests
    Attempt }o--|| Operation : tries
    Attempt }o--|| ProviderBinding : uses
```

The second diagram follows a decision backward to its evidence. A **claim** states something about a subject. An **observation** records what a source said or what a check measured. **Evidence** records how that observation supports, contradicts or qualifies that claim. A decision cites that particular relationship. A later interpretation can coexist with the earlier one.

```mermaid
erDiagram
    Decision ||--|{ Assessment : records
    Assessment }o--o| CriterionRevision : evaluates
    Assessment ||--o{ Citation : cites
    Evidence ||--o{ Citation : supplies
    Evidence }o--|| Claim : assesses
    Evidence }o--|| Observation : interprets
    Subject ||--|{ SubjectRevision : has
    Claim }o--|| SubjectRevision : concerns
    Observation }o--|| SubjectRevision : reads
    Attempt |o--o{ Observation : produced
    Question ||--o{ Answer : receives
    Claim ||--o{ Answer : proposes
```

## Logical records and keys

Each named record has a stable ID unless a composite key is given. A revision has its own ID and retains its parent identity. Definition references identify immutable contents, and timestamps represent UTC instants. A decision therefore identifies the workflow, criterion, skill, capability contract and evidence as they were used. The tables describe ownership and constraints. They can also be used to evaluate a graph or workflow engine.

### Project definitions and intent

| Record | Fields and relationships that matter |
| --- | --- |
| **Project, Actor, AuthorityGrant** | A project owns its work and decisions. An actor identifies a person or service. A grant identifies the actor, project, allowed action, resource scope, issuer and effective period. Keep the authority used at decision time and evaluate current authority before executing an external action. |
| **DefinitionRelease, DefinitionActivation** | A release holds an immutable manifest, its digest and its definition language version. The manifest maps each work kind to its workflow revision and typed policy bindings. It carries the project's type declarations, policy definitions and provider binding references. References to separately stored workflows, skills, contracts and bindings resolve to exact revisions or immutable IDs. An activation records which release a project selected, who selected it and in what order. |
| **WorkItem, WorkRevision, CriterionRevision** | The item has one accountable project. A work revision captures its project-defined work kind, intent, owner and applicable criterion revisions. The item identifies its current revision. A criterion has a stable identity across its revisions. A work item can relate to other items through typed links such as *depends on*. |
| **WorkflowRevision, StepDefinition, TransitionRule, SkillRevision** | A workflow declares its language version and the named, typed policies a project can supply. Each step has typed behavior data, such as a capability request with input mappings or a wait with a deadline. A rule names its input and output steps, its declarative condition and any authority required. A condition can refer to a policy slot by name. A skill reference pins a revision. Entry and exit rules have an empty input or output respectively. |
| **CapabilityRevision, ProviderBinding** | The contract defines typed inputs, possible outcomes, required permissions and the meaning of any external effect. A binding connects a project and contract revision to an identified provider, provider version and authorized scope. Each attempt records which binding it actually used. |

### Execution state graph

| Record | Fields and relationships that matter |
| --- | --- |
| **Run** | Pins the project's activation, the work revision and the workflow revision selected for that work kind. A deliberate change of course starts a successor run for the same work item and records its predecessor and the decision ordering the handoff. Parallel runs remain distinguishable from replacements. |
| **StepVisit, Transition** | Each visit names its run, step definition, opening transition and optional consuming transition. A transition names its run, rule, sequence within the run and time. A waiting visit also records the subject or event it awaits and any deadline. A transition can open several visits in parallel or consume several at a join. |
| **Decision, Assessment, Citation** | A consequential transition has one decision, with actor, authority reference, time, rationale and the target revision when relevant. Each assessment records an outcome and the criterion revision it addresses. A procedural assessment can use the transition rule directly. A citation pairs an assessment ID with an evidence ID. A wait can record an unknown assessment and the missing evidence. |
| **Operation, Attempt** | An operation names the requesting visit, authorizing decision when required, contract revision, inputs, preconditions and stable operation key. An attempt names the operation, binding, attempt number, timestamps and result. Preserve any provider receipt or external ID. An unresolved operation survives a worker restart. |

Visits and transitions form a bipartite graph. Each visit opens once and is consumed at most once. All participating visits must belong to the same run and match the steps allowed by the rule. A join applies the rule's required input set to the same branch group or iteration, recorded on the visits. The controller commits a firing only if the expected visits are still open. Two late callbacks cannot both advance the same branch. Retrying an operation adds an attempt under its existing visit. Returning to a prior workflow step takes a transition and opens another visit.

The set of unconsumed visits describes where the run is now. An exit rule can close one branch while others are still active. A terminal firing with no open visits ends the run. The work item's acceptance decision determines whether the requested outcome was achieved.

### Knowledge graph

| Record | Fields and relationships that matter |
| --- | --- |
| **Subject, SubjectRevision, SourceConnection** | A subject identifies a project concept or source object, such as a service, release, contract or conversation. For external material, use the source namespace and native key, including the container when IDs are local. Record which scoped connection supplied each observation. A revision identifies the observed version, immutable artifact digest or captured snapshot, plus a locator and access scope. Map identities across sources through explicit claims. |
| **Question, Answer** | A question names the project, the subject or work item, the audience and what would settle it. An answer links a question to a proposed claim. Several answers can disagree. An open question can outlive the run that raised it. |
| **Claim** | Names a subject revision, a project-defined predicate and either an object revision or a typed value. Record its applicable time or interval when known. A claim that release A served an environment at noon can coexist with a claim that release B served it later. |
| **Observation** | Names the source revision, passage or event, producer, observation time, collection time and access scope. It can also name a producing attempt and the candidate or environment observed. Store structured values or a reference to captured material. A trusted receipt, a test result and an owner's statement are different observation types. |
| **Evidence** | Names one claim, one observation, the relationship between them, and who or what made that interpretation. Record the extractor revision for machine-derived links. A revised interpretation gets a new identity. **Citation** connects this record to a decision assessment. |

Access applies to queries, derived answers and stored excerpts. The factory evaluates the requesting actor, project and intended audience before returning evidence. A durable citation can retain its identity while its contents become restricted or expire under retention policy. Indexes and graph views can be rebuilt from the records that remain available.

## Consistency at the write boundary

Validate each definition against its declared language version before publishing. Check step behavior, rule operators, data types, graph endpoints, declared capability inputs and outcomes, and every policy slot binding. The manifest digest covers the resolved selections. Published workflow rows own the graph and step behavior. The manifest references those rows and supplies project-specific choices. Credentials and current grants are resolved at use time. An engine must support the pinned language semantics to admit or resume a run. A new operator with different semantics requires a distinct language version or operator identity.

Activation is atomic per project. Admission reads the latest committed activation and writes its ID and the resolved workflow to the run together. Check that the work belongs to the activating project and its kind maps to that workflow in the release. Rolling back appends an activation that selects an earlier release. The activation history explains which defaults governed new work at any point in time.

The schema enforces unique revisions, transition sequence numbers per run, operation keys per project and attempt numbers per operation. Composite keys keep a visit's opening and consuming transitions in the same run. Published definitions and recorded decisions retain their meaning. New claims and observations can identify the earlier records they supersede or correct.

The controller also checks rules that span records. A firing must match the run's pinned workflow and its available visits. A decision's authority must cover its actor, project, target and action. Its assessed criteria must apply to that work revision. The selected provider must fulfill the requested capability revision within the allowed scope. A release rule that requires a passing check must name which assessments need citations and how to match their candidate, environment and freshness. It can then distinguish missing evidence, a failed check and an explicit waiver. The transaction that consumes visits also checks these conditions. Wakeups and providers can submit observations, and only the controller commits the resulting transition.

## Two checks on the design

**The requirement changes after the code passes.** Work item W has revision W1 with criterion C1. Run R1 evaluates commit A. Observation O1 records the check on A, and evidence E1 connects O1 to the claim that A satisfies C1. The review decision cites E1 in its assessment of C1. The owner then adopts W2, which adds criterion C2. A successor run can cite E1 for the criterion that still applies. It must separately assess C2 before authorizing release. Inspecting R1 still yields W1, C1 and the rationale available at the time.

**The release lands and the acknowledgment is lost.** The controller records the release decision and its operation together. The operation key identifies this intended release of a particular artifact to a particular environment and stays the same across retries. The dispatcher rechecks current authority and work revision before publication. When the provider times out, the next attempt reconciles with the original provider and target using that key or external identity. A confirmed landing supplies an observation for the waiting run. If the provider cannot establish what happened, the operation stays unresolved for review. A successor run taking over the same intended effect must reconcile the existing operation before submitting another.

The first case protects the meaning of a decision across revisions. The second depends on the delivery provider's ability to identify its effects. A provider offering only a queue acknowledgment can satisfy a request to submit a rollout. A workflow requiring proof of a live deployment needs a subsequent observation. [Research on review, release and recovery](research/open-source-software-factories.md)
