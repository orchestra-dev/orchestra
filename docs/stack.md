# Orchestra stack

![The core decides. The shell loads its inputs through ports, commits its decisions and dispatches attempts. Storage runs on PostgreSQL, the document store on pgs3, the workflow runtime on Absurd and the agent runner on LangGraph.js. A release binds each capability, such as publish@2, to a provider.](diagrams/parts.svg)

Orchestra has a pure core and a shell around it. The core decides. It checks authority, citations and published workflows, then says what to commit or dispatch. The shell loads the core's inputs through ports, commits its decisions and dispatches attempts to providers. The deployment configuration binds four deployment ports for every project: storage, the document store, the workflow runtime and the agent runner. A project release binds each capability that a workflow declares, such as `publish@2`. [Glossary](../GLOSSARY.md)

| Component | Responsibility in the pilot |
| --- | --- |
| React, TypeScript and Vite | The browser lets a person build a workflow, direct an agent and review the candidate and its evidence together. On reconnect, it reads the committed history after its saved position. |
| Node.js, TypeScript and Effect | The API authenticates each actor. The shell loads the pinned workflow, open visit, grants and evidence for the pure core. The core returns a decision. The shell commits it or dispatches an attempt to the bound provider. |
| LangGraph.js agent runner | Orchestra starts a session with the project's instructions, model and tool bindings. LangGraph.js is the first agent runner provider to qualify. The runner records committed inputs, model responses, tool calls, results and failures through the session port. The session port is the authoritative session log. Checkpoints that LangGraph.js keeps are the provider's own state. |
| Drizzle and Absurd | The storage provider owns the PostgreSQL connection. The shell appends an accepted decision, its citations and an outbox record for the wakeup in one transaction. Absurd, the workflow runtime provider, reads the outbox after commit and wakes the run. The commit needs no Absurd transaction. Orchestra code uses a typed ORM or query builder for database access. |
| PostgreSQL 18 | The pilot primary holds workflow revisions, run and agent histories, evidence, reservations and pending work. PostgreSQL extensions sit behind ports the core owns. The pgs3 extension is the pilot document store provider. Evaluate native PostgreSQL capabilities and extensions first for a new storage requirement. |

## Plugins and agent execution

A workflow declares a versioned capability. The project release binds it to a provider and configuration. A paused run keeps its binding. Connectors submit observations through the core's intake command. Search and tool providers open evidence through its authorized queries. Model and external tool calls run outside database transactions. An approved MCP interface may expose selected commands to an external agent under its own grants or a recorded delegation. [Plugin contract](adr/0003-workflows-bind-capabilities-to-plugin-providers.md) · [Release walkthrough](release-example.md)

A question suspends a turn. The browser commits the user's answer against that question. A replacement worker resumes using the same session, attempt and submission identities. A repeated request for an external effect uses the original operation key to recover its receipt. When the provider outcome is uncertain the attempt stays unresolved. A stop request prevents the stopped attempt from publishing further results. Before resuming, the runner checks access to protected context again. [Agent and evidence contract](agents-and-evidence.md)

## Deployment and qualification

The first trial starts in the browser. A second host can submit evidence under its connector grant. Application and agent workers scale independently of database writers. For the multi-writer trial, K3s schedules the application and database pods on self-hosted machines, StackGres manages the PostgreSQL groups, and Citus routes each stream to its current owner. [Storage layout](storage.md#writer-ownership)

The full browser-to-agent recovery test remains open. Interrupt a tool call after the provider acts, resume on a fresh worker, and reopen the exact result from the browser. Exercise a revoked grant and a retry with a lost reply. The existing tests cover checkpoint recovery, transactional wakeups and cross-writer citations. [Verified behavior and remaining capacity test](verification/README.md)
