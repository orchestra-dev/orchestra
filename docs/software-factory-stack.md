# Orchestra technology stack

The **pilot** uses TypeScript and Effect on Node.js with one PostgreSQL 18 primary for workflow history, evidence, the agent log and durable work. Application plugins speak the core contract. Projects bind the capabilities each workflow needs to providers at release time. Storage adapters use typed database access and evaluate PostgreSQL extensions first. [Core and plugin contracts](adr/0003-workflows-bind-capabilities-to-plugin-providers.md) · [PostgreSQL capability checks](software-factory-postgres.md)

The diagram shows the **multi-writer trial**. A reviewer can open a decision on writer A and follow its citation to an exact revision on writer B. [Cross-writer recovery trial](software-factory-postgres.md#restoring-an-approval-across-writers)

![Orchestra technology stack, from the browser and agent runners through the workflow contract to stream writers and a recovery archive.](diagrams/software-factory/technology-stack.svg)

## Choosing the backend for an organisation

The application model defines the behavior a backend must preserve. An actor uses a current grant, a run follows its pinned definition, an accepted decision names its evidence, and a retry can recover the same outcome. The app must be able to inspect the full committed agent log while the runner is offline. Keep those cases as acceptance tests for any implementation.

Use PostgreSQL as the shared server for committed state and durable work. Each stream has its own ordering counter. On the pilot primary, scoped reservations identify retries and foreign keys protect citation targets. The workflow package keeps work claims and waits. Cross-writer references require the adapter to resolve the target on its owner. An approval checks the open visit and the actor's grant, then records the decision, citations and wakeup in one short transaction. Once it commits, a worker on another node can continue with the decision ID. The application interprets project policy and checks live source permissions. Agent workers call models and tools outside database transactions. [PostgreSQL capability map](software-factory-postgres.md) · [Placement of stream writers](software-factory-locality.md#one-run-with-three-workers)

The TypeScript trial uses Absurd for business workflow execution. Evaluate LangGraph.js first for the agent runner, with its PostgreSQL checkpointer behind the session storage port, and compare its evidence guarantees with Pi's storage contract. Each trusted API node handles the same typed commands. Set a total connection budget across node pools. The worker shell claims work and binds each runner result to its attempt. A replacement node can recover a durable wait or a committed session log by ID. Reconnecting browsers read authorized records after their saved position. [Actor and evidence access](software-factory-application-model.md#people-and-agents-as-actors)

Define operations for admitting a run, deciding a visit, appending a session batch and reading evidence. Commands carry stable actor, run, attempt and request identities as applicable. Their contracts specify order, deduplication and what a successful response means. A Rust implementation can take over an operation behind that contract if the current one misses a requirement. Exercise it against the same records and retry cases before switching writers.

### What would establish sufficient capacity

The workload scenarios span 1,000 to 1,000,000 admissions per day and, independently, 100 to 100,000 sessions actively calling tools. Count new streams, committed records, batches and retained bytes separately. [Workload assumptions and worksheet](research/storage-architecture-trials.md#how-many-streams-would-the-organisation-create)

| What changes | What to measure |
| --- | --- |
| Add application workers with the database and model-provider budget held fixed | Run throughput, queue delay, time to stop an agent during a tool call and time for a disconnected reader to resume. |
| Spread writes over independent streams, then concentrate them on one run | Counter lock waits, committed appends per second, and approval and evidence-read p99 during a binary upload. [Single-primary burst results](research/storage-architecture-trials.md#does-the-pilot-already-need-two-writers) |
| Use 1, 2 and 4 same-sized database hosts with the same standby policy | Measure the busiest writer, coordinator, oldest wakeup and authorized incoming-citation reads. The shared-VM trial measured 742 median appends/s with one writer and 613 with two. [Writer benchmark and production test](research/storage-architecture-trials.md#can-we-add-same-sized-writers) |
| Vary record addressing at a fixed load | Compare the five-table baseline, the split UUID directory with and without partitioning, and the proposed stream-and-record pair. Measure the cost of a remote directory write and the wider reference indexes. [Measured table sizes](software-factory-data-model.md#how-large-is-the-record-history) · [Record address options](software-factory-locality.md#what-could-replace-a-bare-record-uuid) |

## Running a project agent

When Jim submits a task, the service records the work and the requested agent under the project's active release. The workflow interpreter dispatches an attempt to the runner. The runner opens the agent session, supplies the brief to the model and handles each tool call. The browser can show a question as soon as the agent asks it. The work item survives both a browser disconnect and a runner restart.

| Part | Proposed stack | What it owns |
| --- | --- | --- |
| User workspace | React, TypeScript and Vite | A view of the work item with its conversation, current activity, open questions, results and decisions. Use server-sent events for updates and reload retained history on reconnect. [Conductor web dependencies](https://github.com/JimLundin/conductor/blob/220fef8fe0396e844293b6afa531cdb6c4e65bad/web/package.json) |
| Application API | TypeScript and Effect on Node.js, with Drizzle as the typed PostgreSQL candidate | The browser and runner call the same commands. API nodes authenticate the actor, check authorization and submit the writes together in a database transaction. Each operation records its actor and the grant or delegation used. [Actor model](software-factory-application-model.md#people-and-agents-as-actors) |
| Managed agent runner | A Node.js worker using LangGraph.js for the first trial, with Pi Durable as a comparison | Open the conversation, call the selected model, execute tools and accept subsequent user input. Pin the agent definition and versioned tool bindings for each attempt. Bind the session to the project, work item and effective authority before supplying context to the model. [Runner candidates and restart check](research/agent-harnesses.md) |
| Workflow interpreter and record store | PostgreSQL 18 with Absurd as the workflow package to qualify | The interpreter uses the package's worker SDK for waits, dispatch and retries. The API writes the domain decision and emits the wakeup through the SDK on the same connection and transaction. [PostgreSQL capability map](software-factory-postgres.md) |
| Evidence connector | Authenticated outbound HTTPS | The second host submits source observations under its own grant. The app and the runner read committed evidence through the service under the effective reader's current access. [Evidence access](software-factory-application-model.md#evidence-access) |

### Typed database access

Keep handwritten SQL text out of Orchestra code. Try Drizzle for typed reads, writes and transactions. Check out one PostgreSQL client and use it for both Drizzle's transaction and Absurd's bound SDK client. Inside the transaction, write the decision and its citations and call `emitEvent` with the decision ID. PostgreSQL enforces the visit's unique completion reservation across callers on every API node. [Drizzle transactions](https://github.com/drizzle-team/drizzle-orm/blob/0.45.4/drizzle-orm/src/node-postgres/session.ts#L248-L268) · [Absurd connection binding](https://github.com/earendil-works/absurd/blob/0.5.1/sdks/typescript/src/index.ts#L663-L681)

The TypeScript fixture rolled back a decision and its wakeup together. During a live shard move, a committed approval whose HTTP reply was lost returned its original decision ID on a second API node. An Absurd worker there resumed the task with that same ID. Use these cases for future storage adapters. [Approval and retry trial](software-factory-postgres.md#approval-during-a-live-shard-move)

The interpreter keys checkpoints by visit so that a loop can revisit the same step. Absurd retains task checkpoints and retries. Orchestra owns admission, decisions, evidence and the pinned release. [SDKs](https://github.com/earendil-works/absurd/tree/0.5.1#client-sdks) · [Checkpoint compatibility](https://github.com/earendil-works/absurd/blob/0.5.1/docs/patterns/living-with-code-changes.md)

### Store the agent log in PostgreSQL

PostgreSQL is the system of record for the complete committed session log and the evidence it contains. Give each entry a stable identity and keep its order within the session. A finding can cite the exact tool result or response that supports it. The application can read the timeline and follow those references under the reader's current grants without contacting the runner. Mark live output as provisional until its entry commits. Persist any output used as evidence before accepting a citation to it. [Evidence access](software-factory-application-model.md#evidence-access)

LangGraph's published PostgreSQL adapter recovered a paused fixture on a fresh worker. For Orchestra, the shell must supply checkpoint reads and writes through the runner's scoped session operations. Database connections belong to the storage adapter. The next test is whether Orchestra can account for every tool outcome and expose immutable, authorized citations when a worker crashes. Keep business decisions and their signals in the existing Orchestra transaction. [Agent harness comparison and fixture results](research/agent-harnesses.md)

Pi Durable 1.5.0 is the comparison candidate used in Companion. It has a public `Storage` contract and ships without a PostgreSQL backend. The proposed TypeScript adapter translates Pi's storage reads and commit batches into the same scoped Orchestra session operations. It covers ordered entries, conversations, submissions, tasks and document history. Each accepted batch needs its own durable sequence and atomic write. Scope the Pi store to one runner owner and retain its identity on restart. Independent stores can allocate their own sequences. Report a batch's sequence to Pi only after commit. Capture the session, attempt and any references to protected source records when binding entries to the application history. A tool result carrying a protected quotation must retain that source's access reference. [Pi storage types](https://github.com/earendil-works/pi/blob/f9a26365568127461c47a07a37dcb42c140a3ac5/packages/durable/src/types.ts#L1320-L1467) · [Pi storage conformance suite](https://github.com/earendil-works/pi/blob/f9a26365568127461c47a07a37dcb42c140a3ac5/packages/durable/README.md#L892-L915)

### Where a model turn ends and a workflow resumes

Suppose the model calls `ask_user`. The application records the question under the work item and returns its ID. The runner can finish the turn and release compute. When Jim answers in the browser, the service commits his answer against that question and wakes the workflow. The runner uses a stable submission ID to deliver the answer to the recorded conversation. The LangGraph adapter must correlate an Orchestra submission with a thread and its interrupted visit, including when a reply is delivered twice. Persist the mapping between the attempt, session and submission before dispatching the turn. On recovery, reconcile the submission and any mutating tool call by their original keys. A request for an external effect with an unknown outcome stays unresolved until its provider can establish what happened. [Pi submission and resume](https://github.com/earendil-works/pi/blob/f9a26365568127461c47a07a37dcb42c140a3ac5/packages/durable/README.md#L110-L137) · [External operation recovery](software-factory-model-reference.md#runtime-contract)

The runner must also accept a stop request. Record the request, interrupt active model work and check the attempt before accepting another tool call or result. Show any earlier committed effects in the work history. Recheck evidence access before reusing protected context on resume. If a source is no longer readable, rebuild the context from the records the effective reader can still use.

### An optional interface for external agents

If a project enables external agents, an MCP server can expose a selected set of application operations through the TypeScript SDK. For example, a project could approve an integration for `list_reviews` and `submit_finding` while reserving `decide_visit` for other actors. Bind the authenticated caller to an actor and check the exposed operation, project grant and workflow rule on each call. The external system owns that agent's sessions. A managed Orchestra agent uses the core command interface. OpenID Connect for users and OAuth access tokens for external clients are proposed authentication choices. [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) · [Delegated actions](software-factory-application-model.md#people-and-agents-as-actors)

### The first integration trial

1. Exercise LangGraph's PostgreSQL recovery and Orchestra's evidence checks. If qualifying Pi, run its storage conformance suite, including refusal of a later batch after an earlier batch committed. Publish one project agent with a model, release-review instructions and tools to read evidence, ask a question and submit a finding. Start its assignment from the browser. Have it find a check for A while the brief asks about B and ask the user for the missing evidence.
2. Close the browser and restart the runner after the question commits but before its tool receives the reply. Reopen the item, answer the single pending question with the check on B and verify that the runner continues the intended session. The reviewer's page should show the cited finding once, with the agent, brief and evidence revisions.
3. Submit the review in the app. Exercise the other direction in a second run where the project grants the agent the reviewer role. Both actors must meet the same revision and access rules. A revoked review grant must leave the visit open. If a decision response is lost, the same submission should recover the committed decision.
4. On a fresh assignment, stop the active attempt. Check the last committed action and verify that a late tool call cannot advance the work. With the runner offline, open the earlier completed work item in the browser and follow its decision to the exact tool response and source revision. Check that a reader who lost access to the source cannot read its contents through the session log. Run these cases with external MCP access disabled.

The approval fixture exercised the shared Drizzle and Absurd transaction. The browser-to-agent flow still needs end-to-end verification, including a stop during a tool call and a citation reopened after the runner stops. [Approval trial](software-factory-postgres.md#approval-during-a-live-shard-move)

## What we checked on PostgreSQL

On 27 November 2026 we loaded the released SQL for Absurd 0.5.1 and PGMQ 1.13.2 into a disposable PostgreSQL 16.11 instance. Each check used the package directly.

| Check | Result |
| --- | --- |
| Worker A claims a review task and calls `await_event` for visit 8. Insert a synthetic decision and call `emit_event` in one transaction, then roll it back. | No decision survived and worker B found zero runnable tasks. |
| Repeat the decision and signal in one transaction and commit. | Worker B reclaimed the waiting run. Its resumed step returned the ID of the committed decision. |
| Roll back a PGMQ send. Then commit a send and read it with a zero-second visibility timeout to make it eligible for immediate redelivery. | The rollback left zero visible messages. The committed message came back twice with the same ID and increasing read count. |

These checks exercise one wait and one queue. They establish transaction and redelivery behavior on this version. Comparative throughput and provider recovery remain unmeasured in these checks. PGMQ is an alternative when we only need dispatch and want a Rust client. Its acknowledgement accepts a message ID, so the factory must check the current attempt before allowing a late worker to complete a visit. Absurd already supplies a queue for its own tasks. [Absurd SQL](https://github.com/earendil-works/absurd/blob/0.5.1/sql/absurd.sql) · [Absurd event tests](https://github.com/earendil-works/absurd/blob/0.5.1/tests/test_events.py) · [PGMQ SQL](https://github.com/pgmq/pgmq/blob/v1.13.2/pgmq-extension/sql/pgmq.sql) · [PGMQ supported versions and Rust client](https://github.com/pgmq/pgmq/blob/v1.13.2/pgmq-extension/README.md)

<a id="language-and-deployment-consequences"></a>
<a id="when-kubernetes-earns-its-place"></a>

## Operating Orchestra across machines

The pilot can run on one host with Docker Compose. A second host submits evidence through the application contract. In the multi-writer trial, K3s schedules separate API, workflow worker, agent worker and database pods. StackGres manages PostgreSQL with Citus. The application uses the coordinator endpoint, and Citus routes stream reads and writes to the owning writer. [Tested topology and restore](software-factory-postgres.md#extensions-and-partitioned-writers-on-k3s) · [Deployment alternatives](research/deployment-options.md)

<a id="where-postgresql-fits"></a>

Adding an application worker allows more independent tasks to execute. Adding a database writer gives existing streams another owner once their shards move. A standby follows one writer for failover or eligible reads. A reviewer on any application node can open protected evidence on its owner under their current grant. [Ownership and read routing](software-factory-locality.md#placing-streams-on-separate-database-hosts)

<a id="what-we-would-reuse"></a>

The earlier comparison covers the Rust reducer model, subscriptions and licensing for SpacetimeDB. [PostgreSQL and SpacetimeDB comparison](research/spacetimedb.md#workflow-implementation-comparison)
