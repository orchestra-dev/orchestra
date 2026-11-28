# Orchestra stack

![The core decides. The shell loads its inputs through ports, commits its decisions and dispatches attempts. Storage runs on PostgreSQL, the document store on pgs3, the workflow runtime on Absurd and the agent runner on LangGraph.js. The shell reads the outbox from storage and asks the workflow runtime to wake a run. The agent runner calls the core through the session port. A release binds each capability, such as publish@2, to a provider.](diagrams/parts.svg)

Orchestra has a pure core and a shell around it. The core decides. It checks authority, citations and published workflows, then says what to commit or dispatch. The shell loads the core's inputs through ports, commits its decisions and dispatches attempts to providers. The deployment configuration binds four deployment ports for every project: storage, the document store, the workflow runtime and the agent runner. A project release binds each capability that a workflow declares, such as `publish@2`. A port's messages can be serialized, so a provider can later run in another process or language. The wire protocol waits until a provider needs it. [Glossary](../GLOSSARY.md)

| Part | Pilot provider | Responsibility in the pilot |
| --- | --- | --- |
| Browser | React, TypeScript and Vite | The browser lets a person build a workflow, direct an agent and review the candidate and its evidence together. On reconnect, it reads the committed history after its saved position. |
| Shell | Node.js, TypeScript and Effect | The API authenticates each actor. The shell loads the pinned workflow, open visit, grants and evidence for the pure core. The core returns a decision. The shell commits it or dispatches an attempt to the bound provider. After commit, the shell reads the outbox through the storage port and calls the workflow runtime port to wake the run at or after a time. [Workflow runtime contract](records.md#workflow-runtime-contract) |
| Storage | PostgreSQL 18 through Drizzle | The pilot runs one PostgreSQL 18 primary with no replicas. It holds workflow revisions, run and agent histories, evidence, reservations and the outbox. Storage is the only provider with a connection to Orchestra's database. Orchestra code uses a typed ORM or query builder for database access. PostgreSQL extensions sit behind ports the core owns. Evaluate PostgreSQL's built-in features and extensions first for a new storage requirement. [Consistency at the write boundary](records.md#consistency-at-the-write-boundary) · [Scaling past one primary](scaling.md) |
| Document store | `pgs3` on the pilot primary | The `pgs3` extension stores document bytes on the primary. An object and its revision record commit without a shared transaction. [Document store commit](records.md#document-store-commit) Bounded memory during downloads still needs qualification. [Extension limits](https://github.com/pgsty/pgs3/blob/v0.1.2/docs/known-limitations.md) |
| Workflow runtime | Absurd | Absurd delivers wakeups and timers to the shell at least once. Absurd keeps its queue in a database of its own on the pilot primary and never reads Orchestra's, so storage and the workflow runtime can each be replaced without the other. [Workflow runtime contract](records.md#workflow-runtime-contract) |
| Agent runner | LangGraph.js | Orchestra starts a session with the project's instructions, model and tool bindings. LangGraph.js is the first agent runner provider to qualify. The runner records committed inputs, model responses, tool calls, results and failures through the session port. The session port is the authoritative session log. Checkpoints that LangGraph.js keeps are the provider's own state. |

## Capabilities and plugins

A workflow declares the versioned capabilities its steps require. Plugins supply providers, and each project release binds every capability to a provider and configuration. A team can add an integration in a new release while an existing workflow and its history keep their meaning. At startup a provider registers its revision, the capabilities it supports, its configuration schema and its dependencies. If a binding is missing, the previous release stays active. A paused run keeps the providers its release bound.

A provider returns outcomes to the shell. Providers call into Orchestra only through the core's commands and queries. Connectors submit observations through the core's intake command, and each connector's plugin supplies the source access provider for its authority. [Evidence access](agents-and-evidence.md#evidence-access) Search and tool providers open evidence through its authorized queries. An agent runner appends its session log through the session port. Model and external tool calls run outside database transactions. [Release walkthrough](release-example.md)

## Recovery

Archive base backups and the write-ahead log for the primary in S3-compatible storage. Any recovery point restores a decision and the outbox record for its wakeup together, because they share one transaction under the [workflow runtime contract](records.md#workflow-runtime-contract). Before returning protected material from a restore, reconcile revocations against current authority. A restored grant may predate a revocation. [Pilot results](verification/README.md#pilot-on-one-primary)

## Qualification

The pilot still needs the full browser-to-agent recovery test. [#18](https://github.com/JimLundin/orchestra/issues/18) Interrupt a tool call after the provider acts, resume on a fresh runner process, and reopen the exact result from the browser. Exercise a revoked grant and a retry with a lost reply. The existing tests cover checkpoint recovery. The [pilot results](verification/README.md#pilot-on-one-primary) record what the decision and wakeup trial covers.

How the pilot is deployed is open. [#3](https://github.com/JimLundin/orchestra/issues/3)
