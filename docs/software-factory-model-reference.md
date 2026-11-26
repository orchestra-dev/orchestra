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

Every table has a one-word name. A foreign key can name the role it plays. For example, an observation's `source_snapshot_id` identifies the version it read, while its `about_snapshot_id` can identify the version it concerns. The ERD shows all 28 tables. Its top rows connect the workflow definition to the records for an individual run. [Schema and constraints](software-factory-model.dbml)

### Work and authority (6)

| Records | What one row means |
| --- | --- |
| `Project`, `Actor`, `Grant` | A project owns work and policy. An actor identifies a person or service within an identity namespace. A grant gives one actor an action within a project, a scope and an effective period. A grant keeps its grantee, issuer, action and scope. Revocation records its time. A reassignment creates a new grant. |
| `Item`, `Brief`, `Link` | An item is a continuing piece of work. A brief records one revision of its intent, kind and owner. Its optional input snapshot pins the artifact or input manifest supplied with the work. The item selects its current brief. A link is one directed, typed relationship between items. |

### Definitions and activation (5)

| Records | What one row means |
| --- | --- |
| `Definition` | One published revision of a named component. Its project, kind, key and revision number identify it to authors. The schema reference pins the language and shape of its body. The digest covers the schema reference and canonical body, including resolved dependencies. Shared components have a publishing project and can be used by other authorized projects. |
| `Release`, `Deployment`, `Activation` | A release pins the component revisions and routes for a project. A deployment records one successful preparation on a runtime target, including resolved references. An activation selects a deployment for new runs. A release can be prepared on several targets and activated several times. |
| `Binding` | One provider instance, version and authorized scope that fulfills a particular capability definition for a project. An attempt records which binding actually handled it. |

### Definition format

A published workflow owns the steps and rules revised together. Each keyed rule specifies its input and output step keys. Empty inputs denote entry, empty outputs denote exit, and multiple inputs can express a join. A separately reusable skill or contract has its own definition revision. The workflow refers to it by exact identity. This excerpt of Engineering's delivery workflow shows a review gate. References use qualified names for readability. The release records the resolved immutable IDs.

```yaml
kind: workflow
key: delivery
revision: 3
body:
  steps:
    review: {operation: wait}
    release: {operation: invoke, capability: engineering/publish@2}
  rules:
    approved:
      inputs: [review]
      outputs: [release]
      when:
        predicate: engineering/owner-approved@1
        stance: shared/supports@1
        subject: visit.expected_snapshot
      required_action: approve
```

The definition schema is itself data, addressed by an immutable reference such as an artifact digest. A new component shape can use the existing validator and runtime operations. The catalog writer gives published revisions insert-only semantics and verifies the content digest on read or preparation. A unique revision number alone cannot enforce immutability.

At publication, validate the body against the schema identified by its immutable reference. For a workflow, reject duplicate member keys, dangling endpoints, unsupported operations, incompatible capability contracts and inaccessible or unresolved component revisions. Resolve every nested reference under the project's authority. A run gives the pair of workflow revision and local step or rule key a permanent meaning. At execution, check each reported key against that exact definition before recording it. SQL enforces the reference to the definition row. The publisher and runtime must enforce the expected component kind and document-level references. An index of steps, edges or component dependencies can be rebuilt from the published documents.

A brief's input snapshot can pin a manifest of case-specific criteria, audience and other inputs. Several briefs can reference the same criterion revision without copying its contents. Admission validates these references and disallows duplicate selections where the schema expects a set. Historical briefs and their input snapshots retain the membership used for a particular decision. Relational foreign keys still protect the criterion revision on a recorded assessment. A team's definition for that criterion or its pinned policy declares the allowed outcome values.

Projects publish subject types, observation schemas, predicates and evidence stances through the same catalog. For example, a schema can define supplier-verification observations with a registry number and a check date. A procurement rule can require a matching finding about the supplier snapshot in the visit. At intake, validate the payload and referenced definition kinds. At decision time, match the predicate, stance, source scope and candidate snapshot against the pinned rule. Version changes produce new definitions. Keep every revision used by retained history addressable.

### Workflow selection

The factory looks up a workflow in the project that owns the item. The run references the exact definition of kind `workflow`. Its step keys and rule keys are local to that revision.

At publication, resolve each entry in `Release.manifest.work_kinds` to an exact workflow revision and its policy bindings. A project can reference a shared revision by its qualified owner, key and revision. Validate the caller's access to that definition. The published manifest pins the resolved identities and digest. Validate step behaviors, graph endpoints, rule operators, input and outcome schemas, and required authority. A failed preparation leaves the last valid activation in force.

At admission, follow `Brief.item_id` to `Item.project_id`, select that project's current activation, then resolve the brief's `work_kind` in the activated release. An unmapped kind has no workflow to start. Persist the selected workflow ID, activation ID and brief ID on the run. The database enforces those foreign keys. The admission transaction checks that the selected workflow matches the manifest and that the item and activation belong to the same project. The factory also checks that every visit's step key and every fired rule key exist in the workflow pinned on the run. [Two projects using the same work kind](software-factory-data-model.md#where-a-workflow-lives)

### Execution and decisions (8)

| Records | What one row means |
| --- | --- |
| `Run`, `Visit`, `Transition` | A run pins one brief, workflow and activation. A visit is one arrival at one step. It identifies its opening transition, optional consuming transition and, for a wait, its expected snapshot or the brief whose reply can wake it. A transition is one observed firing of a rule. Opening and consuming edges carry causality when several visits are active. |
| `Decision`, `Assessment` | A decision records the rule, answer, grant, time and rationale. It can also name the visit, selected policy and target snapshot. Each assessment records an outcome and reason for a criterion or the rule itself. |
| `Command` | One durable request starts a run or signals a waiting visit. The admission transaction creates the run and its unique start command. A confirmed command records the confirmation time. A separately identified runtime instance supplies its locator on the start command. |
| `Operation`, `Attempt` | An operation identifies one intended read or effect under a stable project-scoped key, with the caller, contract, inputs and preconditions. An attempt is one submission or reconciliation against a provider binding. It records the result or receipt and the resolved worker, model and environment when available. |

### Knowledge and intake (9)

| Records | What one row means |
| --- | --- |
| `Connection`, `Delivery` | A connection identifies a source namespace and authorized scope in the project. A delivery is one inbound event identified by a key within that connection. It can correlate several observations to one thread or inquiry brief. Intake resumes unfinished processing on redelivery. |
| `Subject`, `Snapshot` | A subject is a stable identity for a source object or a project concept. Its key includes the source namespace and any container needed to distinguish local IDs. A snapshot pins the type definition of that particular revision or capture, its locator, digest when available and access rule. Successive captures of the same subject may use different schema revisions. Cross-source identity is an explicit claim. |
| `Observation`, `Claim` | An observation records a passage, measurement or event, its source snapshot, producer, collection time and access rule. It can identify the producing attempt and what was observed. A claim asserts a predicate about a subject snapshot and an object snapshot or typed value. It can specify when the assertion applied or supersede an earlier claim. |
| `Evidence`, `Citation` | Evidence gives one interpretation of one observation in relation to one claim. It records support, contradiction or qualification, the interpreter and time. A citation records which assessment used that evidence. A later interpretation can coexist with the one a reviewer cited. |
| `Finding` | Associates a brief with a proposed claim. Two briefs can share a claim, and competing claims can address the same brief. An inquiry is a project work kind. Its item can outlive a run, its brief pins the question and audience, and its workflow defines what would settle it. A delivery or waiting visit can reference that exact brief. |

The factory checks current authority and the intended audience before returning a passage, a summary or an answer. A citation can retain its identity after retention rules remove its excerpt. Connectors for Teams, Outlook, a repository and CI can supply observations under different access scopes within the same case. [Knowledge gathering across internal systems](research/knowledge-gathering.md#worked-example-across-internal-systems)

## Scoring as a workflow

For a patch review, Engineering publishes a workflow called `score@1`. Its `grade` step pins the skill `acceptance-rubric@2` and requests a capability whose output contract defines the score and scale. The project's release routes the work kind `score` to this workflow. A brief points to the patch through `input_snapshot_id`. Admission checks access to that snapshot and pins the brief, workflow and activation on the run.

The grader returns a report saying which four of five acceptance checks passed. Record one observation with that report as its source snapshot, the patch as its subject (`about_snapshot_id`), and the producing attempt as its provenance. The structured value can hold `{"passed": 4, "total": 5}`. The attempt leads through the operation and visit to the run. The visit's step key resolves to the rubric revision in the run's scoring definition. The delivery workflow can use a rule requiring five passing checks. If it records a decision, its assessment can cite evidence for the claim that the patch met four checks.

For a benchmark, use a snapshot of the fixed case inputs and expected result. Run the baseline and candidate on those inputs, then grade their output snapshots with the same scoring workflow and rubric. A brief can point to a versioned input manifest when the grader needs several inputs, such as the case, output snapshot and producing run ID. The project defines and validates that manifest's fields. Keep the release under test and the release used for grading identifiable through their respective runs.

A planned repetition can have a brief before admission. Each admitted repetition gets a run. A worker retry stays an attempt within that run. A blocked run can have an observed blocker and no grade. Costs, when reported, are observations with an amount and currency. A comparison report reads the runs and observations. If the project requires one published grade per rubric and repetition, its scoring step supplies a stable operation key and selects the confirmed result on replay. [Warp benchmark examples](research/configurable-software-factories.md#how-warp-evaluates-changes-to-the-factory)

## Where the model got smaller

| Change | Dependency that makes it safe |
| --- | --- |
| Put the instance receipt on the start command | Each admitted run has exactly one start command and at most one confirmed instance. Confirmation time and an optional instance locator belong to that start. Reading confirmed starts with a locator reconstructs the former instance mapping. No other table referenced the old instance row. |
| Derive the connection for delivered observations | A delivery identifies exactly one connection. An observation either refers to its delivery or records the connection used for a direct read. The database rejects both paths on the same row. An internally produced observation can have neither path. |
| Derive the deciding actor from the grant | Every decision exercises one grant, and a grant has one immutable grantee. Intake checks the authenticated actor against that grantee. The grant also identifies its issuer. The author of the source observation remains a separate fact. |

When the runtime uses its own instance IDs, the writer makes a canonical, reversible locator from the pinned target and the native ID. For example, encode the UTF-8 bytes of each component in unpadded base64url and join the two encodings with a dot, using the same convention for all targets. This preserves target-local IDs and lets the unique locator constraint reject a second binding to the same execution. A runtime that addresses executions by the factory run ID leaves the locator empty. The confirmed start command remains the record of when the start was acknowledged.

The first reduction moved evaluation into project workflows. The next one reduced 37 tables to 28. Nine tables for workflows, steps, endpoints, rules, skills, capabilities, allowed capabilities, criteria and brief requirements became one definition store plus references in existing brief inputs. The question and answer tables became inquiry briefs and one general finding association. Definition revisions remain reusable and the links from briefs to claims and from assessments to evidence remain many-to-many. Steps and rule endpoints inside a document now depend on publication validation for their integrity.

The remaining records preserve facts that can change independently. A policy can permit publication before a worker performs it. A provider can complete an operation even if its first attempt loses the receipt. An observation can support one claim and qualify another. A later review can cite different evidence. These distinctions give each workflow an execution history and a recoverable account of its evidence. [Entity provenance audit](research/software-factory-model-provenance.md)

## Consistency at the write boundary

The DBML enforces unique project release numbers, the activation's project and deployment match, same-run references on visits, one accepted completion command per visit and unique occurrence keys within a run. A composite foreign key ties a completion command to the decision for that exact run and visit. Several composite keys deliberately carry scope so the database can reject mismatched references.

Application transactions enforce the rest. At admission, validate the brief's project, its mapping to the workflow and the runtime's compatibility with the deployment. Create the start command with the run. At decision time, check the grant, question, visit, candidate and rule. Write the decision, its assessments, citations and command together. Check current authority and any superseding work before dispatch. An obsolete completion requires a fresh review visit. On confirmation, a runtime with a separate identity supplies its canonical locator. Keep confirmed start receipts, delivery-to-connection links and grant identities immutable for the applicable retention period. If a future runtime starts several independent executions for one factory run, those instances will need their own records.

Two cases exercise these boundaries. If brief B adds a criterion after brief A passed review, a successor run can reuse evidence for the unchanged criterion. It still needs an assessment for the added criterion. If publication succeeded but the worker lost its reply, a second attempt looks up the receipt under the same operation key. If the provider cannot establish what happened, the operation stays unresolved. A provider offering a queue acknowledgment can establish that the rollout was submitted. Proof that it reached production needs a later observation. [Review and publication research](research/open-source-software-factories.md) · [Execution trials](research/workflow-engine-comparison.md)
