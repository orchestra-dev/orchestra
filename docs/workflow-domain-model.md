# Workflow domain model

A **workflow** is a procedure with a continuing identity. A **workflow revision** is one published graph of that procedure. A **run** is one execution of a pinned revision. Delivery can have revision 4 in draft, revision 3 in its configuration for new work, and a run still executing revision 2 at the same time.

```mermaid
flowchart LR
    subgraph definition["Workflow stream"]
        wf["Workflow revision 3<br/>steps: review, release<br/>rule: approved"]
    end
    subgraph project["Delivery's project stream"]
        cfg["Configuration<br/>workflows and bindings"]
    end
    subgraph run["Run 42's stream"]
        adm["Admission"] --> v5["Visit 5 · review"]
        v5 --> t10["Transition 10 · approved"]
        d8["Decision 8"] --> t10
        t10 --> v11["Visit 11 · release"]
        v11 --> op["Operation"] --> at["Attempt"]
    end
    cfg -- workflow --> wf
    adm -- configuration --> cfg
    adm -- workflow --> wf
```

## What a workflow revision holds

A workflow revision is one typed record in the workflow's stream. Its value holds local steps and the rules between them. Each relation the revision uses, such as a capability or a predicate, is a reference under the workflow type's `uses.*` relation family. [Relation rules](records.md#types)

```text
Stream  workflow "release"
└─ Record  wf-3   type = workflow revision
      value.steps.review   = {operation: wait}
      value.steps.release  = {operation: invoke, capability: uses.publish}
      value.rules.approved = {inputs: [review], outputs: [release],
                              role: approver,
                              when: {predicate: uses.approval, stance: supports, subject: expected}}

Reference.source  relation        target
wf-3              uses.publish    publish-capability-v2
wf-3              uses.approval   owner-approved
```

A step either waits for a decision or invokes a capability. A rule names its input and output steps, the role allowed to decide it, and the evidence it requires: an interpretation of the expected subject under the named predicate with the named stance. Sequences, branches, loops, forks and joins use step keys in rules. Entry steps, completion, timeouts, retries and correlation for joins are open. [#6](https://github.com/JimLundin/orchestra/issues/6)

[Authoring profile](examples/workflow-authoring/schema-profile-v1.json) · [Workflow schema](examples/workflow-authoring/workflow-v1.schema.json) · [Workflow fixture](examples/workflow-authoring/release.json)

## Configuration

A project's configuration is a record in the project's stream, and the newest one is current. It lists the workflow revisions the project runs and binds each capability those workflows use to a provider and its settings. Changing what new runs use appends a new configuration. A run keeps the configuration it was admitted under until it ends.

## What execution writes

| What happens | Records in the run's stream |
| --- | --- |
| **A run starts** | A new stream opens with its stream record, its access set and the admission. The admission pins the configuration and the workflow revision it read and references the subject, such as candidate B. The first visits commit in the same append. |
| **A step opens** | A visit record holds the step key. Its `openedBy` reference names the admission or transition that opened it, and its `expected` reference names the subject a decision must be about. Two arrivals at the same step are two visits. |
| **A reviewer decides** | The core checks the decision against the open visit, the reviewer's current grant and the cited evidence, and evaluates the rule. The decision, the transition that consumes the visit and the visits it opens commit together. |
| **A provider is called** | The engine appends an operation with its operation key, calls the provider, then appends an attempt with the outcome and receipt. |
| **An agent works** | Each model call and tool call is a step record in the run's stream. [Working with an agent](agents-and-evidence.md#working-with-an-agent-in-orchestra) |

The application derives a visit's status from whether a transition consumed it, and a run's from its open visits. [Current state](records.md#state-keys-and-current-state)

A rule with several inputs fires on specific visits. The core checks that each visit it consumes is open, belongs to the run and satisfies the rule, so overlapping iterations and joined branches stay explainable.

## Lifecycle

| Owner | Lifecycle |
| --- | --- |
| **Workflow** | A draft can be edited freely. Publication checks the step keys, rule endpoints and referenced capabilities and predicates, then appends a revision that never changes. A later edit starts a new draft. |
| **Configuration** | The newest configuration governs new runs. Removing a workflow from it retires the workflow for new work. Earlier runs keep their pins. |
| **Run** | Admission opens it. It stays active while it has open visits. How a run succeeds, fails or is cancelled is open. [#6](https://github.com/JimLundin/orchestra/issues/6) |
| **Visit** | Admission or a transition opens it. A transition consumes it. |
| **Operation and attempt** | An operation has a stable key. Each attempt records an outcome. A lost reply leaves the attempt unresolved, and a retry reconciles under the same operation key. |

**Waiting is scoped to a visit.** If Security is waiting for an owner while Engineering runs a check, both visits are open and the run makes progress on each.

## Authoring and publication

The browser builder and agent tools submit the same typed edits to a draft. An edit names the draft it saw, and a stale draft or a reference to an unknown step fails as a unit with a refusal report naming the field. [Refusal reports](records.md#types) The serialized workflow is JSON. Profile v1 pins JSON Schema Draft 2020-12 and admits a restricted set of keywords. The TypeScript publication check is the one checker, and a JSON import passes the same checks as a draft.

## Admission

A person or agent with a start grant asks the project to run one of its configured workflows on a subject. The admission transaction reads the current configuration, checks that it lists the workflow revision, and appends the new run's first records. How an external event starts a run is open. [#6](https://github.com/JimLundin/orchestra/issues/6)
