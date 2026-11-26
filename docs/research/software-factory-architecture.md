# Designing a software factory

Research and architecture proposal, 25 November 2026

This exploratory design predates the engine comparison. The current architecture assigns live task progression to Flowable and keeps decisions, evidence and external operation identities in the factory. [Current architecture and data model](../software-factory-data-model.md)

The factory's responsibility is to carry a need through to an outcome someone can assess. The need might be a requested capability, a defect observed in use or a question whose answer changes what the team builds. A work item keeps that intent, the person or role accountable for it, and the evidence that would establish success. It can start while the team still has questions about all three. The same work item can outlive several agents, runs and software releases.

## Project foundations

The [software factory foundations](../software-factory-foundations.md) outline the structures the project can build on, who owns each one, and how workflows, knowledge sources and workers can evolve independently.

Three questions give the graphs and the workflow distinct jobs.

| Question | Where the answer belongs |
| --- | --- |
| What may happen next, and who may decide? | The **versioned workflow** defines the actions available, the evidence a consequential decision requires and the authority to take it. A reusable skill can supply a procedure within that workflow. |
| What actually happened to this work? | The **execution state graph** records the path a run took, including attempts, parallel work, waits, repairs and decisions. A reviewer can trace a transition to the workflow version in force at the time. |
| What do we know about the product and its use? | The **knowledge graph** connects requirements, people, dependencies, artifacts, observations and open questions across runs. A source has an author or producer, a time, a scope and an audience. It becomes evidence for a claim when the factory records what it establishes about that claim. |

**A decision connects the graphs.** Suppose an owner changes a requirement after a candidate has passed review. The commit is identical. The passing check still establishes something about that commit under the earlier criterion. The run history still explains why the earlier review passed. The new decision is whether the same evidence covers the revised requirement. If it does, the authorized reviewer can cite it and explain why. If it leaves a gap, the workflow can seek an answer or wait. The factory must be able to express both outcomes. [Orbi's changed-requirement case](open-source-software-factories.md#orbi-shows-which-review-can-survive-a-retry)

**Inquiry belongs throughout the work.** A conversation can reveal an undocumented dependency during planning. A check can uncover one during verification. A production observation can reopen a question after delivery. In each case, a person or agent can follow the lead, identify what remains uncertain and bring the finding to whoever can act on it. The project decides whose word can settle a requirement, which observation can establish behavior, and who may see the supporting material. Those judgments depend on the claim and the audience. [Knowledge gathering across sources](knowledge-gathering.md#the-gathering-pattern)

**The factory can learn across runs.** Several incidents might show that a release check misses the same downstream consumer. Their evidence can justify a change to the verification skill or workflow. The person or role responsible for that procedure decides whether to adopt a new version. An earlier release remains explainable under the version that governed it. [Skills, procedures and statecharts](#skills-procedures-and-statecharts)

These are proposed commitments about what the factory must be able to explain. A project sets its own acceptance criteria and delegation rules. The one-owner, one-repository experiment below is a way to evaluate these commitments. Storage, worker technology and the choice of information sources are implementation decisions.

## What working systems demonstrate

| Source | What the team reports | Design implication |
| --- | --- | --- |
| OpenAI Performance Factory, November 2026 | A task tracker, a dispatcher, cloud execution and event subscriptions carry a performance alert through diagnosis, engineer review and deployment. A subsequent agent compares the original metric with its baseline. | The work item can outlive several agents and a deployment. Record the signal that will settle it when it opens. [Engineering report](https://openai.com/index/how-openai-performance-factory-keeps-chatgpt-fast/) |
| Stripe Payment Method Factory, September 2026 | Stripe reports three new integrations and ten migrations. Its engineers codified recurring steps, delegated provider-specific work, tested against provider sandboxes and used review feedback to revise the instructions. | Start with a recurring class of work whose inputs differ and whose successful outcome is recognizable. Version the procedure and the examples. [Engineering report](https://stripe.dev/blog/stripes-payment-method-factory-orchestrating-agents-for-repeated-custom-integrations) |
| OpenAI Symphony, April 2026, specification revised September 2026 | A tracker-driven dispatcher applies concurrency limits, reconciles running work and gives each issue a workspace. On restart its reference design rebuilds scheduling state from the tracker and disk. | Make the dispatcher small enough to inspect. Record external operation identities when losing them could duplicate a submission or release. [Project description](https://openai.com/index/open-source-codex-orchestration-symphony/) · [Pinned specification, section 14.3](https://github.com/openai/symphony/blob/be10a1b79df723d6d7612b5651c8522704dafb2e/SPEC.md#143-partial-state-recovery-restart) |
| StrongDM Software Factory | StrongDM describes user scenarios held outside the implementation repository and behavioral copies of external services for testing. | Give the verifier control over acceptance examples. A fixture or provider sandbox can cover the first real dependency. Build a service simulator when real scenarios justify its maintenance. [Factory account](https://factory.strongdm.ai/) |

These reports establish that the designs have been used. Their throughput depends on the teams, tools and work they selected. METR provides an independent check on one tempting proxy for productivity. Four maintainers across three projects assessed 296 agent patches. The researchers estimated that roughly half of test-passing patches from the 2024 and 2025 agents studied would have been sent back. Agents had one submission. For a new factory, measure how much work reaches acceptance, how much owner time it takes and what breaks afterward. [METR study, March 2026](https://metr.org/notes/2026-03-10-many-swe-bench-passing-prs-would-not-be-merged-into-main/)

The open-source reference guide follows these decisions into code. Andon ties acceptance criteria to command output and commits. Orbi tests an edit to the reviewed issue while the code stays fixed. Shipmill records a rollback after the live service reported the wrong version. Fabro's recovery tests and GUAC's provenance query give concrete examples for the execution state graph and knowledge graph. [Open-source software factories worth reading](open-source-software-factories.md)

## Reference architecture

Consider a CSV importer whose acceptance criterion requires preserving each row. Entering verification requests a check against the candidate revision. While the result is missing, the run waits. A trusted result showing a dropped row sends the run to repair. Once the repaired candidate passes all required cases, the run proceeds to review. The failed result remains evidence about the earlier revision. An operator can follow either transition back to the observation that justified it.

[![The early controller proposal connects investigation, verification, review and delivery.](../diagrams/software-factory/research-architecture.png)](../diagrams/software-factory/research-architecture.png)

<details>
<summary>Diagram source</summary>

```text
flowchart LR
    I["Owner, issue or product signal"] --> C["Workflow controller"]
    F["Versioned workflow definition"] --> C
    C <--> S[("Execution state graph")]
    K[("Knowledge graph")] -->|Evidence for this transition| C
    C -->|Question, scope and audience| G["Gather evidence"]
    G <-->|Search or read as the authorized principal| X["Project systems, conversations and records"]
    G -->|Cited observations and unresolved claims| K
    C --> W["Isolated worker"]
    W --> A["Candidate revision or finding"]
    A --> V["Independent verifier"]
    V -->|Check result and revision| K
    C -->|Decision needed| H["Owner review"]
    H -->|Decision and scope| K
    C -->|Approved revision| D["Delivery adapter"]
    D --> O["Deployment and product observations"]
    O -->|Observed outcome| K
```

</details>

**A workflow can ask for evidence it does not yet have.** Record the question, the decision it will inform and what would settle it. An investigator can search an internal system, follow a link to the original record, request a check or seek an answer from the owner. Return cited findings, disagreements and gaps to the workflow. A missing answer can leave the run waiting for a specific event, such as a reply from the contract owner or a check for the candidate commit. The gathering pattern applies to Teams, Outlook, internal applications and build systems. [Knowledge gathering across sources](knowledge-gathering.md)

**The controller owns progression.** It decides which work is ready, applies dependencies and budgets, starts attempts and records what would wake a waiting item. A person decides ambiguous product intent and contested tradeoffs. An agent can investigate, propose a plan, edit files or interpret a failure. A project declares the required checks, deadlines, revision matches and approval rules as data. The engine implements comparison, scheduling and permission enforcement, and a provider executes the check. Start with one executable and one transactional database. The controller, dispatcher and review interface can share that process. Worker execution and credentialed release belong across explicit permission boundaries. [Stripe's division of work](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents-part-2) · [OpenAI's task and dispatch design](https://openai.com/index/how-openai-performance-factory-keeps-chatgpt-fast/)

**A project supplies the working context.** Register how to obtain a clean checkout, build it, run the relevant checks and observe delivery. A versioned workflow for a class of work describes its inputs, permitted operations, acceptance criteria and completion signal. A work item names the project, the workflow version, the desired behavior, the allowed scope and the person who can settle open questions. Resolve these into a brief for each attempt. Keep specifications, examples and decisions addressable by revision so another worker can continue with a fresh context. [Stripe's repeated integrations](https://stripe.dev/blog/stripes-payment-method-factory-orchestrating-agents-for-repeated-custom-integrations) · [OpenAI's repository practices](https://openai.com/index/harness-engineering/)

**An attempt has a narrow execution contract.** Its inputs are the brief, base revision, permitted tools, workspace and limits on time, spend and retries. Its outputs are a candidate revision or finding, the checks it ran, and unresolved questions. Give the worker a disposable environment with the checkout and a way to submit its result. Keep operator credentials, the host Docker socket and release authority outside that environment. Candidate code also runs with restricted permissions when the verifier executes it. A worktree separates edits. The operating system or execution environment enforces access. [Codex sandbox design, November 2026](https://openai.com/index/inside-the-codex-sandbox/) · [GitHub runner security](https://docs.github.com/en/actions/reference/security/secure-use)

**The verifier owns its observations.** Project acceptance rules determine which observations suffice for the decision. Bind each result to the candidate revision, the version of the criteria, the check that ran and its output. Keep decisive fixtures and check definitions independently controlled. The worker can add regression tests as part of the patch. Use a deterministic check for an observable invariant. For a judgment such as whether a new interface is understandable, show the owner a preview and the agreed examples. An agent reviewer can point out gaps and request evidence. Record who accepted the result. [Anthropic's evaluation methods](https://www.anthropic.com/research/demystifying-evals-for-ai-agents) · [StrongDM's scenarios](https://factory.strongdm.ai/)

**The delivery adapter owns publication.** It receives the reviewed revision, checks the integrated result against the current target and returns the landed revision. Material edits after review reopen the relevant decision. When deployment is part of the work, record the deployed revision and check the original outcome. A release that leaves the symptom in place goes back to investigation with its evidence. A research-only item can close with an accepted finding. [OpenAI's post-deployment verification](https://openai.com/index/how-openai-performance-factory-keeps-chatgpt-fast/) · [GitHub's integration checks](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue)

## Skills, procedures and statecharts

Neo4j's November 19 talk distinguishes execution, context and procedure graphs. The procedure graph gives the workflow an explicit form. The Agent Instruction Protocol models a skill as steps with typed inputs, outputs and dependencies. A step can call a deterministic script or give an agent instructions where judgment is needed. The September paper evaluated agent interpretation of that graph. By November, the authors' project also documented a runtime that enforces control flow and records runs. [Neo4j talk](https://neo4j.com/videos/neo4j-live-graph-engineering-making-agent-workflows-repeatable/) · [AIP paper, version 2](https://arxiv.org/html/2606.04781v2) · [November implementation](https://github.com/zach-blumenfeld/aip/tree/86ad27f762b6aed7e660c74415c87e050c6c0408)

In this design, the knowledge graph can hold the versioned procedure alongside the evidence. They have distinct meanings. A procedure step specifies which check to run. An execution transition points to that step and to the observation that justified the move. The observation identifies the check, candidate revision and result. Those links let an operator ask which version of a skill produced a release decision and inspect its evidence. In the other direction, Neo4j describes distilling recurring patterns in past runs into a proposed skill whose steps link back to their sources. That gives the owner examples to review before adopting a new procedure. [Neo4j on skill distillation](https://neo4j.com/blog/genai/from-agent-memory-to-portable-skills/)

Lauren Tan's `/statechart` skill in Cursor's pstack gives the designer a way to test the transition rules. It runs the TLC model checker on a bounded TLA+ model, draws the reachable states in Mermaid and reports paths that break an invariant. For the factory, try the rule “every release has a trusted passing result for the revision being released.” Let the model change the candidate while a check is running. If it finds a path where the old result authorizes release of the new candidate, replay that sequence against the controller. This checks the design before a live run encounters the race. [Skill and handoff instructions](https://github.com/cursor/plugins/blob/0b46ec399d55f2829e88822998f53b84944837d3/pstack/skills/statechart/SKILL.md) · [Tan's pull request](https://github.com/cursor/plugins/pull/741)

## State, waiting and recovery

Record consequential decisions as transitions. A worker can choose how to investigate inside an authorized step. If it discovers work that would change the agreed scope, it can submit a proposal and continue when the owner settles it. When a dispatcher finds no eligible work, expose the unmet condition, the active rule and the evidence it considered. Factory's change from Missions to Workstreams and Wheelhouse's experience with an idle queue both inform these choices. The companion notes cover 14 AI Engineer talks, with recordings and examples for the execution and knowledge graphs. [Factory on changing scope](https://ai.engineer/code/2026/talks/luke-alvoeiro) · [Wheelhouse on dispatch](https://ai.engineer/code/2026/talks/steve-yegge) · [AI Engineer talks on software factories](ai-engineer-software-factory-talks.md)

For a larger feature, keep the user-facing acceptance criteria on a parent work item. Have a planner propose independently reviewable changes and the dependencies between them. The owner can settle choices about behavior before implementation. The controller can dispatch a child once its dependencies have landed on the feature branch. Verify the assembled feature against the parent criteria. This gives a team a place to judge an experience that no individual patch delivers.

Keep a work item's lifecycle separate from its attempts. The item can be waiting for a decision, a build or a deployment while consuming zero model time. An attempt records the worker, model and instructions used, input revision, start and stop times, cost where available, output and reason it ended. Store large logs, previews and test artifacts outside the database and put their references on the attempt. The operator needs to see what is waiting, why, what it has cost and which action would move it.

Before a side effect, persist the intended operation, a stable ID and its preconditions. If a network reply is lost or the host stops, query the external system for that operation and revision. Resume from the confirmed result. Where a provider has no dependable way to identify an earlier submission, show the ambiguity for resolution. A duplicate event or an old worker finishing late must have no authority to advance the current attempt. A single dispatcher and transactional claims are enough for the pilot. Polling can wake waiting work without exposing a public endpoint. [Temporal's execution history](https://docs.temporal.io/workflows) · [Temporal's activity retry semantics](https://docs.temporal.io/activities) · [Symphony's recovery contract](https://github.com/openai/symphony/blob/be10a1b79df723d6d7612b5651c8522704dafb2e/SPEC.md#143-partial-state-recovery-restart)

## The first experiment

The full AI Engineer survey adds two cases worth exercising in this pilot. Deliver duplicate notifications for a single defect and verify that both observations resolve to one investigation. Then disclose a downstream consumer that the initial dependency graph missed. The release decision should name which consumers the check covered, the revision they exercised and who authorized release. Record the latest integrated revision and the latest verified revision separately so a later failure remains visible. [Survey findings and sources](ai-engineer-full-survey.md)

Use four cases from the open-source projects to test the controller and delivery adapter. Edit a criterion after review with the code unchanged. Deliver a passing result for a superseded commit. Lose the acknowledgment after a merge lands. Finally, make a deployed service report the wrong version. For each case, check which observation the factory retained and which transition it allowed. [Expected outcomes and source projects](open-source-software-factories.md#what-to-build-into-the-first-factory)

1. **Choose one recurring, verifiable job.** For example, take defects in a CSV importer. One report says a quoted comma silently shifts the remaining columns. The brief includes the expected row count and field values. The verifier maintains another example and checks existing supported inputs. For this case, the verifier should expose the failure on the original revision and pass the corrected one. A patch that simply drops the troublesome row fails the row-count check.
2. **Run the whole path with one worker.** Start a clean checkout, submit a patch, verify it and give the owner the diff, evidence and cost in one place. Keep release under owner control in the pilot. Exercise a lost reply after submission and a restart while waiting for checks. Success means one submission, evidence for the right revision and the ability to finish after the restart. For a deployed importer, check the affected input against the released version.
3. **Compare against today's way of working.** Replay a handful of resolved defects from their original revisions with the eventual fixes and decisive fixtures withheld from the worker. Then try comparable live defects. Count accepted items out of all attempted items. Divide total owner minutes and total run cost, including failures, by accepted items. Track elapsed time, reopened defects and regressions alongside those figures. This sample identifies failure modes and informs the next investment. [OpenAI's incident replays](https://openai.com/index/how-openai-performance-factory-keeps-chatgpt-fast/) · [DORA's delivery measures](https://dora.dev/guides/dora-metrics/)
4. **Expand at the measured constraint.** If review dominates, improve the brief, change size and evidence. If clean builds dominate, improve the reproducibility and startup time of the workspace. If ready work waits while verification and review have capacity, add a second worker on independent items. Turn recurring failures into a proposed change to the workflow or tooling, then rerun the historical examples before promoting it. [Stripe's workflow revisions](https://stripe.dev/blog/stripes-payment-method-factory-orchestrating-agents-for-repeated-custom-integrations)

The first implementation decision is how to run one versioned workflow across a restart with independent evidence and a known owner for the release. Evaluate candidate trackers, workflow engines, agent runtimes and CI systems against that demonstration. It gives each tool a concrete job and makes the later reuse decision testable.
