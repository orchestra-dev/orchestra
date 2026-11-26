# Software factory architecture and data model

Proposed logical design, 26 November 2026

A project defines what counts as an acceptable outcome. The factory records which procedure a run followed, what people and tools observed, and who authorized the next action. The model gives independent identities to a work item, a run, a piece of evidence and a decision. One item can take several runs, and one observation can inform several decisions. The companion DBML file specifies the records, keys and relationships in full. [Logical schema](software-factory-model.dbml) · [Factory foundations](software-factory-foundations.md)

[Download the six architecture and data model diagrams as a PDF](diagrams/software-factory/software-factory-diagrams.pdf)

## Architecture

Project authors publish a versioned procedure. The factory evaluates the project's rules against evidence. Flowable owns the active tasks, timers, worker leases and execution history of the runs it hosts. The adapter translates between the project vocabulary and Flowable's deployed definitions and task occurrences.

[![Project definitions, evidence intake, the decision handler, the workflow adapter and Flowable.](diagrams/software-factory/architecture.png)](diagrams/software-factory/architecture.png)

<details>
<summary>Diagram source</summary>

```text
flowchart TB
    Authors["Project authors"] --> Release["Definition release<br/>process, skills, policies and capability bindings"]
    Release -->|deploy exact revisions| Adapter["Workflow adapter"]
    Release -->|rules for this run| Policy["Factory decision handler"]
    Sources["Teams, Outlook, GitHub and other sources"] -->|event or scoped read| Intake["Source connectors and intake"]
    Intake --> Knowledge[("Knowledge graph<br/>questions, claims, observations and sources")]
    Knowledge -->|permitted evidence and citations| Policy
    Policy -->|decision and durable command| Ledger[("Factory records")]
    Ledger -->|deliver pending command| Adapter
    Adapter <-->|start run, deliver decision, read history| Flowable["Flowable<br/>active tasks, timers and leases"]
    Flowable -->|work available| Workers["Capability workers"]
    Workers -->|authorized operation| Target["Code host, CI or deployment system"]
    Target -->|result or receipt| Workers
    Workers -->|record attempt and evidence| Ledger
    Workers -->|observations| Intake
    Adapter -->|observed visits and transitions| Ledger
    Ledger -->|observed history and decisions| View["Run view"]
    Knowledge -->|cited evidence| View
```

</details>

A workflow can ask for evidence by capability, such as “find the contract that governs this importer.” A source binding selects an installed connector and the scope it can read. A trigger can also open work from a message. Intake records the delivery identity once and resumes any unfinished processing on redelivery. It records the source revision, passage, author, collection time and audience for each observation. A Teams report, a requirement in Outlook and a CI result can contribute different evidence to the same decision. [Knowledge gathering across internal systems](research/knowledge-gathering.md#worked-example-across-internal-systems)

### Deployment

[![The factory and Flowable services use separate schemas; workers interact with both services.](diagrams/software-factory/deployment.png)](diagrams/software-factory/deployment.png)

<details>
<summary>Diagram source</summary>

```text
flowchart LR
    Client["Author or project user"] --> App["Factory application<br/>API, intake, policy and workflow adapter"]
    App --> FactoryDB[("Factory schema<br/>definitions, decisions, evidence and commands")]
    App --> Engine["Flowable service"]
    Engine --> EngineDB[("Flowable schema<br/>instances, tasks, jobs and history")]
    Worker["Worker process"] -->|claim and complete work| Engine
    Worker -->|request operation, record result| App
    Worker --> External["Connected systems"]
    App --> Objects[("Access-controlled artifact storage")]
```

</details>

For the pilot I would deploy a factory application, a Flowable service and worker processes. The two schemas can use one PostgreSQL server with separate owners. The application stores large artifacts by reference. The factory reads engine state through the adapter API. New workflows, policies and source bindings can ship as definition releases. A new connector requires deploying its implementation. The execution and knowledge graphs are logical views over these records. A graph index can be added when traversal workloads justify it. [Engine comparison](research/workflow-engine-comparison.md)

### From approval to engine history

[![An owner reply becomes evidence. An accepted decision generates a command for an exact Flowable task.](diagrams/software-factory/approval.png)](diagrams/software-factory/approval.png)

<details>
<summary>Diagram source</summary>

```text
sequenceDiagram
    actor Owner
    participant F as Factory intake and policy
    participant DB as Factory store
    participant A as Workflow adapter
    participant E as Flowable
    Owner->>F: Reply to the open review question
    F->>DB: Save delivery and source observation
    F->>A: Resolve the expected wait occurrence
    A->>E: Inspect run and active task
    E-->>A: Review visit for spec B
    A-->>F: Visit identity and expected revision
    alt Reply approves A or lacks authority
        F->>DB: Retain the evidence and leave the question open
    else Authorized owner approves B
        F->>DB: Commit decision, citations and completion command together
        A->>DB: Read pending command
        A->>E: Complete this occurrence with decision ID and command ID
        E-->>A: Completion receipt or correlated history
        A->>DB: Confirm command and project observed transition
    end
```

</details>

A reply is evidence as soon as intake records it. The factory can then reject a stale answer without losing the record of what the user said. An accepted decision records which action the project authorized. The engine transition appears in the execution graph only once the adapter observes it. If the response is lost, the adapter reconciles the original command against engine history. This contract is part of the proposed factory adapter. The engine trial verified exact definition binding and publication recovery separately. A later visit to the same named step is a different occurrence.

### What the adapter must support

| Operation | Contract |
| --- | --- |
| Deploy a release | Validate supported step semantics, compile the project workflow, resolve all child definitions and retain an immutable map of portable revisions to concrete engine IDs. For Flowable, use exact child definition IDs. |
| Start an admitted run | Target the deployment pinned at admission and pass the factory run ID as correlation. Recover the native instance identity on retry. |
| Inspect a run | Read its open tasks and history, map native occurrences to portable step and rule IDs, and report which occurrence and subject revision a reply concerns. |
| Deliver a decision | Address the exact run and visit, with a stable command ID, decision ID and expected revision. Confirm the result or report a stale, pending or ambiguous outcome. |

The adapter carries the guarantees of each operation through to the caller. For example, after a lost start response, a business-key search can find an existing Flowable instance. An empty search under concurrent starts is insufficient proof that issuing another start is safe. A receiver that can atomically deduplicate commands can retry automatically. Otherwise the adapter holds an ambiguous command for reconciliation. Active runs stay bound to their admitted deployment. A deliberate move to another engine creates a linked successor run and reconciles outstanding effects first.

## Relationships at a glance

The release and deployment records answer “what did we intend to run, and where did it run?” A release can be deployed more than once. Activation selects one verified deployment. A run can be admitted before the engine acknowledges its start.

[![Work revisions and activated definition deployments identify what each run executes.](diagrams/software-factory/release-model.png)](diagrams/software-factory/release-model.png)

<details>
<summary>Diagram source</summary>

```text
erDiagram
    Project ||--o{ DefinitionRelease : publishes
    DefinitionRelease ||--o{ EngineDeployment : compiles
    EngineDeployment ||--o{ DefinitionActivation : backs
    DefinitionActivation ||--o{ Run : admits
    WorkItem ||--|{ WorkRevision : revises
    WorkRevision ||--o{ Run : starts
    WorkflowRevision ||--o{ Run : governs
    Run ||--o| EngineInstance : correlates
```

</details>

The execution graph joins observed engine history to decisions and operations. A **visit** is one arrival at a step. A review loop creates a new visit each time it returns. An accepted decision can exist while its command awaits delivery and its eventual transition has yet to occur.

[![A run links visits, decisions, commands, observed transitions and external operations.](diagrams/software-factory/execution-model.png)](diagrams/software-factory/execution-model.png)

<details>
<summary>Diagram source</summary>

```text
erDiagram
    Run ||--o{ StepVisit : visits
    StepDefinition ||--o{ StepVisit : defines
    Run ||--o{ Decision : records
    StepVisit |o--o{ Decision : concerns
    Run ||--o{ EngineCommand : queues
    Decision |o--o| EngineCommand : authorizes
    Run ||--o{ Transition : observes
    TransitionRule ||--o{ Transition : defines
    Decision |o--o| Transition : authorizes
    Transition ||--o{ StepVisit : opens
    Transition |o--o{ StepVisit : consumes
    StepVisit ||--o{ Operation : requests
    Operation ||--o{ Attempt : receives
    ProviderBinding ||--o{ Attempt : handles
```

</details>

The knowledge graph links a decision to the evidence its assessments cited. In these diagrams, a circle means optional, a bar means one, and a fork means many. A **claim** states something about a subject. An **observation** records what a source said or what a check measured. **Evidence** records how that observation supports, contradicts or qualifies that claim. A decision cites that particular relationship. A later interpretation can coexist with the earlier one.

[![Decision assessments cite evidence that connects claims to observations and source revisions.](diagrams/software-factory/evidence-model.png)](diagrams/software-factory/evidence-model.png)

<details>
<summary>Diagram source</summary>

```text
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
    SourceConnection ||--o{ SourceDelivery : receives
    SourceDelivery |o--o{ Observation : supplied
    Attempt |o--o{ Observation : produced
    Question ||--o{ Answer : receives
    Claim ||--o{ Answer : proposes
```

</details>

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

### Engine bindings and execution history

| Record | Fields and relationships that matter |
| --- | --- |
| **EngineDeployment, DefinitionActivation** | A successful deployment identifies the engine target, adapter and version, compiled artifact digest and an immutable mapping of portable revisions to native definitions. Each activation selects exactly one deployment from the same release. The manifest stays portable across environments. |
| **Run, EngineInstance** | A run pins the work revision, workflow and activation at admission. The adapter records the native instance reference after confirming the start. The pair of engine target and native instance reference identifies one factory run. A successor run records its predecessor and the decision ordering a handoff. |
| **StepVisit, Transition** | Factory-side history derived from engine observations. Each visit identifies the native occurrence within its run, the step, opening transition and optional consuming transition. A review visit names its expected revision and can link to a question. Each transition records a stable engine occurrence reference, workflow rule and timestamp. A transition can open several visits or consume several at a join. |
| **Decision, Assessment, Citation** | A decision records the run, rule, actor, authority grant, answer, optional selected policy reference and target revision. A decision at a wait names the visit. An assessment can evaluate a criterion or the rule itself. A citation points to the evidence used in that assessment. An observed transition can link back to the decision that authorized it. |
| **EngineCommand** | A durable request to start a run or complete a wait. A start is unique per run. A completion carries a decision and targets one exact visit. The delivery status and receipt distinguish a pending request, confirmed delivery, an obsolete wait and an outcome requiring reconciliation. Once a completion becomes obsolete, the workflow must open a fresh review occurrence before accepting another decision for that gate. |
| **Operation, Attempt** | An operation identifies the intended external effect or read, its stable project-scoped key, requester, contract, inputs and preconditions. Each attempt records its actual provider binding, time, mode and result. For an agent, capture the resolved skill, harness, model and environment identifiers to the extent the provider reports them. A provider's receipt identifies what happened outside the engine. |

The adapter imports engine history idempotently by run and occurrence. It gives visits stable IDs so the factory can refer to them before a decision arrives. For a source that exposes several lifecycle events for one occurrence, the adapter qualifies its reference by event kind. The sequence number provides display order. Opening and consuming edges preserve causality across forks, joins and loops. Imported history can lag. Live task status and eligibility to advance come from the engine. A terminal engine instance ends the run. The project's acceptance criteria determine whether the work item achieved its outcome.

### Knowledge graph

| Record | Fields and relationships that matter |
| --- | --- |
| **Subject, SubjectRevision, SourceConnection** | A subject identifies a project concept or source object, such as a service, release, contract or conversation. For external material, use the source namespace and native key, including the container when IDs are local. Record which scoped connection supplied each observation. A revision identifies the observed version, immutable artifact digest or captured snapshot, plus a locator and access scope. Map identities across sources through explicit claims. |
| **SourceDelivery** | A connector deduplicates incoming events by connection and source delivery key. A delivery can retain its thread and the question it answers. Several observations can cite one delivery. Polling a source directly can also produce observations. |
| **Question, Answer** | A question names the project, the subject or work item, the audience and what would settle it. An answer links a question to a proposed claim. Several answers can disagree. An open question can outlive the run that raised it. |
| **Claim** | Names a subject revision, a project-defined predicate and either an object revision or a typed value. Record its applicable time or interval when known. A claim that release A served an environment at noon can coexist with a claim that release B served it later. |
| **Observation** | Names the source revision, passage or event, producer, observation time, collection time and access scope. It can also name a producing attempt and the candidate or environment observed. Store structured values or a reference to captured material. A trusted receipt, a test result and an owner's statement are different observation types. |
| **Evidence** | Names one claim, one observation, the relationship between them, and who or what made that interpretation. Record the extractor revision for machine-derived links. A revised interpretation gets a new identity. **Citation** connects this record to a decision assessment. |

Access applies to queries, derived answers and stored excerpts. The factory evaluates the requesting actor, project and intended audience before returning evidence. A durable citation can retain its identity while its contents become restricted or expire under retention policy. Indexes and graph views can be rebuilt from the records that remain available.

### Evaluating changes to the factory

A project can compare two factory releases by running the same case against each deployment. A **BenchmarkCaseRevision** pins the starting inputs, repository revisions and success criteria. An **EvaluationTrial** identifies the case, deployment, comparison group, repetition, actual run if it started, outcome and measured cost. Use an evaluation project or environment with test provider bindings so a trial can exercise publication against a simulator. The run uses the selected release through an evaluation activation. Validate that its deployment matches the trial. A case can also remain blocked before a worker starts.

A **TrialScore** links the trial and an immutable **ScorerRevision** to the observation containing the judgment and its inputs. These observations can support a claim about a proposed skill change. An adoption decision can cite that claim just as a release decision can cite a passing check. This gives the team a way to compare definitions before project activation and to examine later live outcomes separately. [Worked example of factory evaluation](research/configurable-software-factories.md#how-warp-evaluates-changes-to-the-factory)

## Consistency at the write boundary

Validate each definition against its declared language version before publishing. Check step behavior, rule operators, data types, graph endpoints, declared capability inputs and outcomes, and every policy slot binding. The manifest digest covers the resolved selections. Published workflow rows own the graph and step behavior. The manifest references those rows and supplies project-specific choices. Credentials and current grants are resolved at use time. An engine must support the pinned language semantics to admit or resume a run. A new operator with different semantics requires a distinct language version or operator identity.

Deployment precedes activation. A failed compile or incomplete binding leaves the current activation in place. Admission checks that the work belongs to the activating project and maps to its selected workflow. It writes the run and the start command together. The adapter writes the confirmed native instance mapping against that run. A rollback for future runs appends an activation selecting a previously verified deployment. In-flight runs keep their recorded selection.

**At the decision boundary**, deduplicate the source delivery, verify the responding actor's current grant, match the question, visit and expected revision, and evaluate the rule from the run's release. Store the decision, assessments, citations and command in one factory transaction. Enforce one accepted completion command per waiting visit. Apply the rule's policy and criterion revisions to the candidate, environment and time in scope. A receipt or a projected transition can arrive later. Recheck applicable current grants and supersession at dispatch. If two events race, only a command that the engine accepts for that exact occurrence can advance it.

**At the engine boundary**, a receiver can record the command ID alongside completion in the engine transaction. On timeout, correlate the instance, occurrence and decision before confirming or retrying. A closed task alone cannot distinguish approval from cancellation or another decision. Unprovable outcomes remain unresolved. History import must preserve visit identities already cited by decisions, for example by deriving IDs from the run and native occurrence. Engine history retention must cover this reconciliation window, and the factory retains the decision and its observed receipt within project retention rules.

**At the provider boundary**, the worker claims engine work and registers or recovers the factory operation by its stable key before acting. The operation carries the originating decision where authorization is required. Record the attempted provider binding and reconcile an unknown result with that provider. Starting new work under a successor run also requires resolving any existing effect with the same key.

DBML enforces the identifiers, per-run occurrence uniqueness, single completion per visit, release/deployment match and same-run references shown in the schema. A composite key ties a completion command to the decision for that same run and visit. The application also checks that a rule belongs to the pinned workflow and the engine instance belongs to its admitted target. It checks current grants, source access, capability compatibility and any project-specific evidence requirements. The workflow engine serializes advancement of native tasks.

## Two checks on the design

**The requirement changes after the code passes.** Work item W has revision W1 with criterion C1. Run R1 evaluates commit A. Observation O1 records the check on A, and evidence E1 connects O1 to the claim that A satisfies C1. The review decision cites E1 in its assessment of C1. The owner then adopts W2, which adds criterion C2. A successor run can cite E1 for the criterion that still applies. It must separately assess C2 before authorizing release. Inspecting R1 still yields W1, C1 and the rationale available at the time.

**The release lands and the acknowledgment is lost.** The factory records the release decision. When the engine schedules publication, the worker registers the operation under that decision before calling the provider. The operation key identifies this intended release of a particular artifact to a particular environment and stays the same across retries. The dispatcher rechecks current authority and work revision before publication. When the provider times out, the next attempt reconciles with the original provider and target using that key or external identity. A confirmed landing supplies an observation for the waiting run. If the provider cannot establish what happened, the operation stays unresolved for review. A successor run taking over the same intended effect must reconcile the existing operation before submitting another.

The first case protects the meaning of a decision across revisions. The second depends on the delivery provider's ability to identify its effects. A provider offering only a queue acknowledgment can satisfy a request to submit a rollout. A workflow requiring proof of a live deployment needs a subsequent observation. [Research on review, release and recovery](research/open-source-software-factories.md)
