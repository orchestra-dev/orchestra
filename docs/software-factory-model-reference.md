# Software factory model reference

Proposed logical design, 26 November 2026

The execution graph records how a run progressed. The knowledge graph records what people and systems observed and how those observations bear on claims. A decision connects the two. It identifies the run, rule, authority and exact subject of the decision. Its assessments cite the evidence used at the time. [Architecture and ERD](software-factory-data-model.md) · [Full DBML](software-factory-model.dbml)

## Runtime contract

Project authors configure workflows, steps, rules, skills and provider bindings as versioned data. One runtime owns live progression for an admitted run, including active visits, deadlines, worker leases and recovery. The factory owns the meaning of a decision and the evidence for it. The provider that performs an external action owns the receipt for its effect.

| Operation | Guarantee the factory needs |
| --- | --- |
| Prepare a release | Validate the supported language and freeze the selected definitions, including child workflows and policies. Record the resolved references and digest in a deployment. An interpreter can use the unchanged release and its digest directly. |
| Start a run | Use the admitted deployment and stable run and command IDs. A retry recovers the same execution or reports that its outcome is unresolved. A runtime that addresses runs by factory ID can use that ID throughout. |
| Inspect a run | Return its live visits with stable occurrence identities. A second visit to the same review step gets its own identity, even when both visits concern the same candidate. |
| Signal a visit | Apply the decision to the exact run, visit and expected snapshot. Serialize competing signals. Describe the outcome as confirmed, obsolete, pending or unresolved and return the evidence for confirmation. |
| Read history | Return stable occurrence keys for observed transitions and visits. Preserve their causal links across forks, joins and loops. Re-reading a page of history must yield the same occurrences. |

A direct implementation can commit the command, progression and receipt in one local transaction. A separate runtime can return the receipt later. After a lost response, confirm the run, occurrence and decision using durable history or receiver-side deduplication. A closed task alone is ambiguous. Retain the history needed for reconciliation. The comparison exercised pinned definitions, stale approvals and recovery of a **publication**. Recovery of factory start and visit commands still needs a conformance test for each implementation. [Recorded behavior and trial limits](research/workflow-engine-comparison.md)

### Deployment

A first installation can run the factory API, intake, policy evaluation and runtime in one application process, with a worker process for capability execution, a transactional store for durable records and access-controlled storage for large artifacts. A runtime hosted separately implements the same operations through an adapter and can own its own persistence. The boxes in the architecture diagram can share a process. Relational joins can supply both graphs. A graph or search index can be rebuilt as access rules and query loads change.

Publishing a project definition changes what newly admitted runs do without redeploying the application. Installing a connector or a runtime with new execution semantics requires code. Reverting a project definition appends an activation pointing to a previously prepared deployment. An explicit handoff to a successor run records the decision and reconciles outstanding effects first. [Factory foundations](software-factory-foundations.md)

## Record definitions

Every table has a one-word name. A foreign key can name the role it plays. For example, an observation's `source_snapshot_id` identifies the version it read, while its `about_snapshot_id` can identify the version it concerns. The ERD shows all 41 tables. Its top rows connect the workflow definition to the records for an individual run. [Schema and constraints](software-factory-model.dbml)

### Work and authority (8)

| Records | What one row means |
| --- | --- |
| `Project`, `Actor`, `Grant` | A project owns work and policy. An actor identifies a person or service within an identity namespace. A grant gives one actor an action within a project, a scope and an effective period. A grant keeps its grantee, issuer, action and scope. Revocation records its time. A reassignment creates a new grant. |
| `Item`, `Brief`, `Link` | An item is a continuing piece of work. A brief records one revision of its intent, kind and owner. The item selects its current brief. A link is one directed, typed relationship between items. |
| `Criterion`, `Requirement` | A criterion defines one version of an acceptance statement. A requirement assigns that exact criterion to a brief. Several briefs can share it. |

### Definitions and activation (11)

| Records | What one row means |
| --- | --- |
| `Release`, `Deployment`, `Activation` | A release is one immutable project manifest with its digest and language version. A deployment identifies that release prepared for a particular runtime target and version. Its resolved references can point back to the release itself. An activation selects one deployment for new work in the project and records the actor and sequence. The same release can be prepared for two targets or activated more than once. |
| `Workflow`, `Step`, `Skill` | A workflow is one immutable version of a procedure with named policy slots. A step is one named behavior in that workflow, with typed configuration and an optional skill. A skill is one version of a reusable procedure. |
| `Rule`, `Endpoint` | A rule defines when the workflow can advance and which decision action it requires. Each endpoint assigns one step to the input or output side of that rule. An entry can have no inputs, an exit no outputs, and a join several inputs. |
| `Capability`, `Usage`, `Binding` | A capability is one version of a contract for inputs, outcomes, authority and external effects. A usage declares that a step may request the capability. A binding identifies the provider instance, version and scope that can fulfill it for a project. |

### Workflow selection

The factory looks up a workflow in the context of the project that owns the item. The graph belongs to one workflow revision. Every step and rule references its workflow ID, and each endpoint identifies a rule, a step and a direction. Validate that both ends belong to the same workflow. A step can also name a skill or declare a capability through a usage.

At publication, resolve each entry in `Release.manifest.work_kinds` to an exact workflow revision and its policy bindings. A project can reference a shared revision by its qualified owner, key and revision. Validate the caller's access to that definition. The published manifest pins the resolved identities and digest. Validate step behaviors, graph endpoints, rule operators, input and outcome schemas, and required authority. A failed preparation leaves the last valid activation in force.

At admission, follow `Brief.item_id` to `Item.project_id`, select that project's current activation, then resolve the brief's `work_kind` in the activated release. An unmapped kind has no workflow to start. Persist the selected workflow ID, activation ID and brief ID on the run. The database enforces those foreign keys. The admission transaction checks that the selected workflow matches the manifest and that the item and activation belong to the same project. The factory also checks that every visit's step and every fired rule belong to the workflow pinned on the run. [Two projects using the same work kind](software-factory-data-model.md#where-a-workflow-lives)

### Execution and decisions (8)

| Records | What one row means |
| --- | --- |
| `Run`, `Visit`, `Transition` | A run pins one brief, workflow and activation. A visit is one arrival at one step. It identifies its opening transition, optional consuming transition and, for a wait, its expected snapshot or open question. A transition is one observed firing of a rule. Opening and consuming edges carry causality when several visits are active. |
| `Decision`, `Assessment` | A decision records the rule, answer, grant, time and rationale. It can also name the visit, selected policy and target snapshot. Each assessment records an outcome and reason for a criterion or the rule itself. |
| `Command` | One durable request starts a run or signals a waiting visit. The admission transaction creates the run and its unique start command. A confirmed command records the confirmation time. A separately identified runtime instance supplies its locator on the start command. |
| `Operation`, `Attempt` | An operation identifies one intended read or effect under a stable project-scoped key, with the caller, contract, inputs and preconditions. An attempt is one submission or reconciliation against a provider binding. It records the result or receipt and the resolved worker, model and environment when available. |

### Knowledge and intake (10)

| Records | What one row means |
| --- | --- |
| `Connection`, `Delivery` | A connection identifies a source namespace and authorized scope in the project. A delivery is one inbound event identified by a key within that connection. It can correlate several observations to one thread or question. Intake resumes unfinished processing on redelivery. |
| `Subject`, `Snapshot` | A subject is a stable identity for a source object or a project concept. Its key includes the source namespace and any container needed to distinguish local IDs. A snapshot identifies one revision or capture with its locator, digest when available and access rule. Cross-source identity is an explicit claim. |
| `Observation`, `Claim` | An observation records a passage, measurement or event, its source snapshot, producer, collection time and access rule. It can identify the producing attempt and what was observed. A claim asserts a predicate about a subject snapshot and an object snapshot or typed value. It can specify when the assertion applied or supersede an earlier claim. |
| `Evidence`, `Citation` | Evidence gives one interpretation of one observation in relation to one claim. It records support, contradiction or qualification, the interpreter and time. A citation records which assessment used that evidence. A later interpretation can coexist with the one a reviewer cited. |
| `Question`, `Answer` | A question gives its audience and what would settle it. It can outlive the run that raised it. An answer proposes an existing claim for a particular question. Several claims can answer a question and several questions can use a claim. |

The factory checks current authority and the intended audience before returning a passage, a summary or an answer. A citation can retain its identity after retention rules remove its excerpt. Connectors for Teams, Outlook, a repository and CI can supply observations under different access scopes within the same case. [Knowledge gathering across internal systems](research/knowledge-gathering.md#worked-example-across-internal-systems)

### Factory evaluation (4, optional)

| Records | What one row means |
| --- | --- |
| `Case`, `Scorer` | A case pins one version of a benchmark's starting inputs and success criteria. A scorer pins one version of the rubric and its implementation. |
| `Trial`, `Score` | A trial is one planned or attempted repetition of a case against a deployment, with its comparison group, outcome, cost and run if one started. A score links the trial and scorer to the observation containing that judgment. A blocked trial can have no run or score. |

Projects can add these four tables when they start comparing releases against a fixed task set. Use test provider bindings for simulated effects and verify that the trial's run uses its recorded deployment. A later adoption decision can cite an evaluation observation through the same evidence model. [Warp factory evaluations](research/configurable-software-factories.md#how-warp-evaluates-changes-to-the-factory)

## Where the model got smaller

| Change | Dependency that makes it safe |
| --- | --- |
| Put the instance receipt on the start command | Each admitted run has exactly one start command and at most one confirmed instance. Confirmation time and an optional instance locator belong to that start. Reading confirmed starts with a locator reconstructs the former instance mapping. No other table referenced the old instance row. |
| Derive the connection for delivered observations | A delivery identifies exactly one connection. An observation either refers to its delivery or records the connection used for a direct read. The database rejects both paths on the same row. An internally produced observation can have neither path. |
| Derive the deciding actor from the grant | Every decision exercises one grant, and a grant has one immutable grantee. Intake checks the authenticated actor against that grantee. The grant also identifies its issuer. The author of the source observation remains a separate fact. |

When the runtime uses its own instance IDs, the writer makes a canonical, reversible locator from the pinned target and the native ID. For example, encode the UTF-8 bytes of each component in unpadded base64url and join the two encodings with a dot, using the same convention for all targets. This preserves target-local IDs and lets the unique locator constraint reject a second binding to the same execution. A runtime that addresses executions by the factory run ID leaves the locator empty. The confirmed start command remains the record of when the start was acknowledged.

The original 42 tables become 41. Seven tables use composite primary keys to record associations. They are Link, Requirement, Usage, Endpoint, Answer, Citation and Score. For example, embedding evidence IDs in an assessment would sacrifice a foreign key for each citation. Moving the assessment ID onto evidence would prevent two assessments citing the same interpretation. Collapsing a decision into a transition would hide the interval between the owner approving B and the runtime confirming that the visit advanced. The audit gives the sources and design rationale for each original entity. [Entity provenance audit](research/software-factory-model-provenance.md)

## Consistency at the write boundary

The DBML enforces unique project release numbers, the activation's project and deployment match, same-run references on visits, one accepted completion command per visit and unique occurrence keys within a run. A composite foreign key ties a completion command to the decision for that exact run and visit. Several composite keys deliberately carry scope so the database can reject mismatched references.

Application transactions enforce the rest. At admission, validate the brief's project, its mapping to the workflow and the runtime's compatibility with the deployment. Create the start command with the run. At decision time, check the grant, question, visit, candidate and rule. Write the decision, its assessments, citations and command together. Check current authority and any superseding work before dispatch. An obsolete completion requires a fresh review visit. On confirmation, a runtime with a separate identity supplies its canonical locator. Keep confirmed start receipts, delivery-to-connection links and grant identities immutable for the applicable retention period. If a future runtime starts several independent executions for one factory run, those instances will need their own records.

Two cases exercise these boundaries. If brief B adds a criterion after brief A passed review, a successor run can reuse evidence for the unchanged criterion. It still needs an assessment for the added criterion. If publication succeeded but the worker lost its reply, a second attempt looks up the receipt under the same operation key. If the provider cannot establish what happened, the operation stays unresolved. A provider offering a queue acknowledgment can establish that the rollout was submitted. Proof that it reached production needs a later observation. [Review and publication research](research/open-source-software-factories.md) · [Execution trials](research/workflow-engine-comparison.md)
