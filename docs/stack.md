# Orchestra stack

![Pilot application components above the Citus topology exercised in the multi-writer trial.](diagrams/technology-stack.svg)

| Component | Responsibility in the pilot |
| --- | --- |
| React, TypeScript and Vite | The browser lets a person build a workflow, direct an agent and review the candidate and its evidence together. On reconnect, it reads the committed history after its saved position. |
| Node.js, TypeScript and Effect | The API authenticates each actor. The shell loads the pinned workflow, open visit, grants and evidence for the pure core. The core returns a decision. The shell commits it or dispatches an attempt to the bound provider. |
| Managed agent worker | Orchestra starts a session with the project's instructions, model and tool bindings. LangGraph.js is the first implementation to qualify. The runner records committed inputs, model responses, tool calls, results and failures through the session port. |
| Drizzle and the Absurd SDK | The storage adapter owns the PostgreSQL connection. The shell binds the SDK to the same transaction as the domain write so an approval, its citations and its durable wakeup commit together. Orchestra code uses a typed ORM or query builder for database access. |
| PostgreSQL 18 | The pilot primary holds workflow revisions, run and agent histories, evidence, reservations and pending work. PostgreSQL extensions sit behind core-owned adapters. Evaluate native PostgreSQL capabilities and extensions first for a new storage requirement. |

## Plugins and agent execution

A workflow declares the versioned capabilities its steps require. Plugins supply providers, and each project release binds every capability to a provider and configuration. A team can then add an integration or change the agent runner while an existing workflow and its history keep their meaning. At startup a provider registers its revision, the capabilities it supports, its configuration schema and its dependencies. If a binding is missing, the previous release stays active. A paused run keeps the providers its release bound.

A provider returns outcomes to the shell and reads Orchestra data only through the core's scoped commands and queries. Connectors submit observations through the core's intake command. Search and tool providers open evidence through its authorized queries. The storage and workflow runtime providers own Orchestra's database connections. PostgreSQL extensions run behind them and use PostgreSQL's own interface. Model and external tool calls run outside database transactions. An approved MCP interface may expose selected commands to an external agent under its own grants or a recorded delegation. [Release walkthrough](release-example.md)

A question suspends a turn. The browser commits the user's answer against that question. A replacement worker resumes using the same session, attempt and submission identities. A repeated request for an external effect uses the original operation key to recover its receipt. When the provider outcome is uncertain the attempt stays unresolved. A stop request prevents the stopped attempt from publishing further results. Before resuming, the runner checks access to protected context again. [Agent and evidence contract](agents-and-evidence.md)

## Deployment and qualification

The first trial starts in the browser. A second host can submit evidence under its connector grant. Application and agent workers scale independently of database writers. For the multi-writer trial, K3s schedules the application and database pods on self-hosted machines, StackGres manages the PostgreSQL groups, and Citus routes each stream to its current owner. [Storage layout](storage.md#writer-ownership)

The full browser-to-agent recovery test remains open. Interrupt a tool call after the provider acts, resume on a fresh worker, and reopen the exact result from the browser. Exercise a revoked grant and a retry with a lost reply. The existing tests cover checkpoint recovery, transactional wakeups and cross-writer citations. [Verified behavior and remaining capacity test](verification/README.md)
