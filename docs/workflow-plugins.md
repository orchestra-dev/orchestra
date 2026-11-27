# Orchestra's workflow core and plugins

A workflow step asks for a capability, such as finding evidence or running a review agent. The project release pins the provider for that capability. An application plugin implements Orchestra's typed capability contract and uses scoped Orchestra commands and queries whenever it needs application data. The same contract applies to a plugin loaded in the API process and one running on a remote worker.

![Clients and plugins use the Orchestra contract. The shell passes facts to the pure workflow core and carries out its decisions. Storage and execution adapters implement the shell's internal ports. Only these adapters connect to PostgreSQL.](diagrams/software-factory/workflow-plugins.svg)

Take an evidence search for candidate B. The shell invokes the bound `evidence.search@1` plugin. The plugin asks Orchestra for matching evidence through a scoped query. The shell uses its internal lookup port and applies the reader's current access before releasing any records or snippets. The plugin can cite the returned record IDs and revisions. The PostgreSQL adapter owns the index lookup and database connection. A Teams connector can still call Teams with its source credentials and submit what it found through Orchestra.

## Where the code belongs

| Part | Responsibility in the first trial |
| --- | --- |
| Pure workflow core | Given the pinned release, visit state, current authority and an input, return a rejection or an accepted transition and the effects it requires. The same inputs produce the same decision in a test or a running node. |
| Thin application shell | Authenticate the caller, load the facts and pass them to the core. Invoke bound capabilities, deliver typed results and execute the requested effects. Commit a transition against the visit and authority on which the decision depended. |
| Application plugins and clients | Providers implement versioned capabilities for work such as running a project agent, reading CI or publishing an artifact. The runner submits session batches and tool requests through Orchestra. The React workspace and optional MCP adapter use the same actor commands. |
| Storage and execution adapters | Implement core-owned ports for evidence lookup, session history and durable work. Use typed data access such as Drizzle and the Absurd SDK. The trusted writer can commit a decision and its wakeup on one connection. PostgreSQL holds evidence, decisions and the complete committed agent log. |
| PostgreSQL extensions | Install and operate extensions inside PostgreSQL. The search adapter can use native full-text search or a qualified `pg_search` installation. An operator can use `auto_explain` to investigate a slow query. Each extension follows PostgreSQL's interface. |

## How a workflow acquires a capability

1. **Register the provider.** For the first trial, ship first-party plugins as TypeScript modules registered when an API or worker starts. Each registration identifies the plugin revision, the capability contract revisions it implements, its configuration schema and its dependencies. The shell supplies scoped Orchestra operations and any external source credentials the provider needs. Storage adapters report which lookup features the deployment supports and hold the database credentials.
2. **Bind it for a project.** The workflow definition references a versioned capability with typed inputs, outcomes and any external effects. The project chooses an available, compatible provider and configuration for each required contract. Activation checks the bindings and records the resolved revisions in the release. If one is missing, the author sees which step needs it and the previous release remains active. Enabling a provider makes it available to the project. A person or agent still needs a current grant to use it. A new release can select another provider for future runs. [Definition format and release selection](software-factory-model-reference.md#definition-format)
3. **Invoke it under the actor's authority.** Once the core authorizes the call, the shell records the run, visit, attempt and stable operation key and dispatches typed input. The provider returns a result, a request for input, a failure or a receipt as its contract permits. The core checks whether the current attempt can accept it. The shell records the accepted evidence and provenance. A finding supplies evidence. The core advances the visit when its rule is satisfied. An authorized agent can submit a decision through the same command as a person. [Actors and delegation](software-factory-application-model.md#people-and-agents-as-actors)
4. **Recover the same work.** If the pinned provider goes offline, the workspace shows which visit is waiting. The core applies the visit's timeout or retry rule. A retry uses the original operation key. If an external action may already have succeeded, the provider looks up its receipt or reports an unresolved outcome. A late worker cannot complete a superseded attempt. The browser can still open previously committed history under the reader's current permissions. [Recovery contract](software-factory-model-reference.md#runtime-contract)

## A release review

The Delivery workflow asks for relevant evidence on candidate B, invokes the project's review agent, then waits for a decision. These are illustrative bindings for one release.

| Workflow step | Contract | Provider for this release |
| --- | --- | --- |
| Find evidence for B | `evidence.search@1` returns authorized record IDs and source revisions for a query | Evidence-search plugin using Orchestra's scoped evidence query |
| Investigate the release criteria | `agent.run@1` starts the pinned agent with its brief and permitted tools, and returns a cited finding or an open question | LangGraph.js runner on a TypeScript worker |
| Decide whether B can ship | A core decision rule checks the eligible reviewer, the candidate revision and the required evidence | The person or agent holding the review grant submits the command |

Suppose search finds a passing check for A. The review agent cites it and asks for the check on B. The question and the eventual answer survive a worker restart. To try a new search index, the deployment can qualify `pg_search` behind the evidence lookup port. To change which agent runner implements `agent.run@1`, the project pins the new provider in a new release. An existing run keeps its original binding. Its citations still resolve to their exact records. Each runner must preserve the full PostgreSQL session history and resume guarantees. [Agent harness trial](research/agent-harnesses.md)

The first architecture check is to run that workflow with an initial provider, pause it, and activate a second release with another provider for the same contract. Confirm that the old and new runs invoke their pinned providers, that a missing dependency prevents activation, and that revoking the actor's grant prevents a pending action. This exercises the boundary before investing in plugin distribution or a general-purpose loader.
