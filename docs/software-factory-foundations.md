# Software factory foundations

Proposed architecture, 26 November 2026

Orchestra runs agents on behalf of its users. Two components keep the project record of that work. **Workflow** defines how a project acts and keeps a state graph of what each run did. **Evidence** keeps a knowledge graph of claims, source observations and interpretations. At a decision, a workflow applies its rule to cited evidence under the authority of the acting person or agent. A delegation can limit that authority to a specific action on behalf of another actor. The decision records what it authorized. The run records what happened next. [Architecture and ERD](software-factory-data-model.md)

A project is a named scope for workflow configuration. Delivery can activate a release workflow in which Engineering prepares a change, Security approves it and Operations deploys it. All three teams participate in one run under Delivery's configuration. Procurement can activate an onboarding workflow independently. The factory checks the actor's grant at each governed step and the reader's access to each source.

## Processes and policy as data

The workflow core resolves capabilities and governs each visit. Plugins supply providers for actions and integrations. Teams can add a provider for an existing contract or publish a new contract and compose it into a workflow. A change to shared execution semantics belongs in the core. [Core, plugins and project bindings](workflow-plugins.md)

Prefer a versioned definition whenever a project changes what work means, which evidence it needs, or how existing operations compose. Use the same definition catalog for workflow graphs, agent definitions, reusable procedures, capability contracts and knowledge vocabulary. The runtime supplies execution and validation. Streams identify histories. Where the factory repeats an operation as history grows, prefer work bounded independently of that history. For example, each append increments one stream counter and writes the assigned position on the record. Typed records preserve exact definitions, occurrences and assertions. Named references connect decisions to their authority and evidence. Reservations let a retry find the record already committed for a request. [Definition format and validation](software-factory-model-reference.md#definition-format)

The two components use records with different lifetimes. **Definitions** describe work the project permits. **Execution records** describe what a particular run did. **Knowledge records** describe what people and systems observed and what claims those observations support. Changing a definition can affect a future decision without rewriting either graph.

| Project authors define | The factory and runtime provide |
| --- | --- |
| Work kinds, fields, criterion types, and the subjects and relationships the project reasons about | Stable identities, type validation and references to revisions. A work item supplies the actual field values and criteria. |
| Triggers, workflow steps, transitions, reusable skills, time limits, retry rules and what wakes a waiting step | Scheduling, branching, waiting, bounded retries and recovery. A step can request any capability with a compatible contract. |
| Which sources can answer a class of question, how fresh the evidence must be, and when to ask a person | Reading under the caller's authority, preserving provenance and returning unresolved or conflicting findings. |
| The observations a decision requires, which subject and revision they must concern, and which role may accept the outcome | Evaluation of typed conditions against recorded evidence, enforcement of current grants and a record of the rule and citations used. |
| Capability contracts and project bindings to sources, workers and verifiers | Dispatch to installed providers, validation of their results and reconciliation of external effects. |

A project release can route work kinds to different workflow and policy revisions. This JSON fragment illustrates release configuration. Individual workflow definitions have their own [versioned JSON Schema](examples/workflow-authoring/workflow-v1.schema.json).

```json
{
  "work_kinds": {
    "defect_fix": {
      "workflow": "change-delivery@3",
      "policies": { "release": "owner-reviewed@2" }
    },
    "investigation": {
      "workflow": "investigation@2",
      "policies": { "close": "cited-finding@1" }
    }
  },
  "policies": {
    "owner-reviewed@2": {
      "all": [
        { "check_passed": { "check": "regression@1", "subject": "candidate.revision" } },
        { "approval": { "role": "service-owner", "subject": "candidate.revision" } }
      ]
    }
  }
}
```

The delivery workflow declares a policy named `release`. When it reaches that decision, the factory resolves the policy against the run's pinned definition release. A passing check for commit A and an approval for commit B leave the decision open. A second project can bind the same workflow to a different release policy. An investigation can finish with a cited finding under its own workflow.

**Compose definitions by reference.** Share a workflow or skill once. Give projects named policy slots and typed parameters for the choices they own. Work items supply inputs such as a candidate revision or target environment. Resolve those bindings at publication so a reviewer can see where each effective rule came from. At run time a project can explain which condition matched or which observation is still missing.

**Publish definitions separately from the application.** An author edits a draft. Before activation, resolve references to immutable revisions, check types and capability contracts, and compare decisions on sample or historical inputs. Report any missing fact the proposed rule would need. This comparison evaluates rules without dispatching real operations. A project activates the validated set as one release. New runs pin that activation. Restoring an earlier release for future runs is another recorded activation. Changing course on work already in progress uses the explicit handoff between runs. Current permissions still apply before every read or action.

Start a new process as a workflow definition. Add shared schema only when the process needs a fact or guarantee the factory cannot already represent. For example, a project can score two releases by running each on the same input snapshot and grading both outputs with the same scoring workflow revision. Each grade is an observation. The project can cite those observations when deciding which release to adopt. [Scoring as a workflow](software-factory-model-reference.md#scoring-as-a-workflow) · [Warp benchmark research](research/configurable-software-factories.md#how-warp-evaluates-changes-to-the-factory)

**Extend the smallest part that owns the change.** Adding an approval or changing which evidence settles a question is a definition change. Connecting a new service that can perform an existing capability calls for a provider implementation and a binding. Introducing a new execution guarantee, such as a joint decision across independently governed projects, calls for a change to the runtime contract and its definition language. Keep conditions inspectable and free of side effects. A rule can request more evidence through a workflow step and be evaluated again once the evidence arrives.

## What each part owns

| Structure | Responsibility |
| --- | --- |
| **Project and work item** | A project groups the workflow revisions, vocabulary and policy bindings selected together at activation. A work item identifies the outcome sought and who can settle open questions. Its identity survives a revised brief, a different worker or a second run. Related items can express dependencies or contribute to a larger outcome. |
| **Workflow and skill** | A versioned workflow defines the choices available at each step, what can authorize them and what to do when information is missing. A skill is a reusable procedure a step can invoke. Projects can share a skill and adopt new revisions at different times. |
| **Execution state graph** | A run follows a specific workflow revision. It records the steps actually taken, attempts, waits, decisions and external operations. The runtime owns live visits and their progression. The factory joins observed execution history with the decisions, citations and external operations it owns. |
| **Knowledge graph** | Subjects, claims, open questions and observations can be referenced across runs. An observation identifies its source and revision, what it concerns, when it applied and who may use it. New findings can support, qualify or contradict an earlier claim. |
| **Decision** | A consequential transition identifies the work item, the applicable criterion or rule, the actor, the grant or delegation authorizing the action, and the evidence cited at the time. The execution graph records what the decision authorized. The evidence references explain why. |
| **Capability and provider** | A workflow can request an observation, a verification, a candidate change or a publication. Each capability declares its own inputs, possible outcomes, required authority and any external effect. A provider implements that contract and translates its native identities and statuses at the boundary. |

These are logical responsibilities. They can begin as modules in one application. A database, a graph index, a message bus and the number of services are separate decisions. The two graphs describe relationships the factory must be able to recover and query. The five-table candidate places each stream in one project. Each run pins the configuration selected at admission. Authorized runs in different projects can cite the same source. [Relational and native graph comparison](software-factory-data-model.md#what-a-native-property-graph-would-store)

Preparation, start, inspection, signaling and history form the workflow runtime contract. The agent runner executes model turns and tool calls within the work that a run assigns. A runtime in the factory process can use the factory's identifiers and transaction. An independently deployed runtime can correlate its own occurrences and receipts through an adapter. In both cases a run keeps the definitions selected at admission. [Runtime contract and deployment](software-factory-model-reference.md#runtime-contract)

The overview traces an approval through the records that connect observed execution history to source evidence. [Architecture and ERD](software-factory-data-model.md) · [Full schema](software-factory-model.dbml) · [Evidence for the entity choices](research/software-factory-model-provenance.md)

## The boundaries that make change local

**Projects can configure the same workflow differently.** The shared execution model needs to understand a wait and what can wake it. A project workflow can say "wait for the data owner to accept this change." Another project can require a reproducible test instead. Adding either rule changes the workflow of the project that needs it. Domain concepts such as a downstream consumer belong in the project's knowledge model. Other projects can adopt their definitions when they need to exchange that information.

**Workflows depend on capabilities.** For example, a verification request names the candidate, the criterion and the scope to check. The response identifies what was actually checked and the evidence it produced. A project can change which verifier fulfills that request. If a replacement can check only one environment, it must report that narrower scope. The workflow can then decide whether the result satisfies its criterion. Permission to perform a check and authority to accept the outcome are distinct.

**Evidence has an identity independent of its interpretation.** Several decisions can cite the same observation, and one decision can cite several sources. Preserve the identity of the subject, the source revision or captured observation, and the exact relationship being asserted. Search indexes, summaries and dashboards can then be rebuilt from the records their audience is entitled to use. A correction or conflicting report stays distinguishable from what an earlier reviewer knew. Current access and retention rules govern what can still be displayed.

**A request for an external action has an identity independent of a worker attempt.** If a release succeeds and the worker loses the acknowledgment, its successor needs to establish what happened before acting again. The run owns the outstanding request. The publication provider owns the means to identify the external effect. An unresolved result is a legitimate reason for a run to wait.

## How the factory evolves

| Change | Where it belongs | What happens to existing work |
| --- | --- | --- |
| A new internal system holds relevant knowledge | Add a source provider. Extend the project vocabulary only if the source introduces a concept the project needs to reason about. | Existing decisions retain their citations. A new observation can reopen a question that the workflow allows a reviewer to reconsider. |
| A team adopts a new engineering practice | Publish a revision of the skill or workflow and choose which projects use it. | New runs can use it immediately. An active run keeps its recorded procedure unless an authorized decision explicitly changes course and identifies which work requires rechecking. Current permissions still govern every action. |
| A different worker or verification tool becomes available | Bind a provider that fulfills the capability's contract. Record which provider and version handled each attempt. | The work item and run keep their identities. A change to what a result *means* requires an explicit change to the contract and the rules that consume it. |
| The factory takes on a different kind of work | Define its workflow, accepted outcome and evidence. Add a capability if the work requires an action the factory cannot yet express. | An investigation can finish with an accepted finding while a delivery workflow waits for an observed production outcome. Each project continues to use its own completion rules. |

For example, suppose releases move to a delivery system that returns "accepted for rollout" while the old one returned the version already serving traffic. The new provider can report that the rollout was requested and later supply an observation of the live version. The release workflow can wait between those events. A research workflow and its knowledge sources have no dependency on that change. If the business also wants to count a queued rollout as delivery, that is a change to the project's acceptance rule and deserves a separate decision. [Release and rollback evidence](research/open-source-software-factories.md#shipmill-checks-what-users-actually-received)

Use representative past runs as compatibility examples when a shared contract changes. In the rollout example, exercise a queued request, a confirmed deployment and a lost acknowledgment. Check what each consuming workflow would conclude. If existing consumers would take a different action from the same evidence, give the changed meaning a distinct version and let each affected workflow adopt it deliberately.

I would revisit the shared model when a new requirement changes a guarantee that multiple parts of the factory rely on. One example would be two independently governed projects needing to make one binding decision together. Each decision in this proposal is evaluated under one run's pinned configuration. Joint authority would require an explicit design for consent and withdrawal across that boundary. A second repository, another source of context or a new worker can all fit within the existing model.

The [architecture research](research/software-factory-architecture.md) traces these choices to working factories. The [knowledge-gathering research](research/knowledge-gathering.md) examines how a workflow can obtain evidence under different access rules.
