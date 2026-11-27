# Orchestra's workflow core and plugins

A workflow author chooses the steps a project needs. A step can ask for a capability such as finding evidence, running a review agent or publishing a change. A project binding selects the plugin provider that implements that capability. The core knows how to run the step, check who may act, and record the outcome. The provider knows how to do the work. To add a CI system, implement the check-reading contract in a plugin, register the provider and bind it for the project. The core can already invoke that contract.

```mermaid
flowchart TD
    UI["React workspace"] -->|start, steer, decide| Core["Workflow core · TypeScript and Effect"]
    MCP["Optional MCP adapter"] -->|approved actor commands| Core
    Release["Project release · workflow, rules, bindings"] --> Core
    Core -->|state, evidence and durable work| PG["PostgreSQL 18 · typed storage and Absurd adapter"]
    Core -->|dispatch a bound capability| Workers["Plugin providers on worker nodes"]
    Workers -->|result, citations or receipt| Core
    Workers --> Agent["Run a project agent · LangGraph.js or Pi"]
    Workers --> Source["Read a source · Teams, CI or another system"]
    Workers --> Search["Find evidence · native text search or pg_search"]
    Search --> PG
```

## Where the code belongs

| Part | Responsibility in the first trial |
| --- | --- |
| Workflow core | Publish and pin workflow releases. Admit runs, open visits, dispatch attempts, wait, resume and cancel. Apply actor grants and workflow rules before accepting a result or advancing a visit. Give each operation and each piece of evidence a stable identity. |
| Workflow capability plugins | Supply typed providers for work such as searching evidence, reading a CI check, running an agent or publishing an artifact. A provider can run in the same deployment or on a worker with access to the source. A workflow can use a connector and a human decision without starting an agent. |
| Storage and execution adapters | PostgreSQL keeps the full committed agent log, evidence and decisions. Drizzle is the typed data-access candidate. Absurd supplies durable claims, waits and wakeups behind the core's execution interface. The trusted writer can commit a decision and its wakeup on one connection. |
| Clients and operator tools | The React workspace and optional MCP adapter call the same actor commands. PostgreSQL extensions live on the database server. An evidence-search provider can use `pg_search` or `pgvector`. An operator can use `auto_explain` to investigate slow queries without adding a workflow step. |

## How a workflow acquires a capability

1. **Register the provider.** For the first trial, ship first-party plugins as TypeScript modules registered when an API or worker starts. Each registration identifies the plugin revision, the capability contract revisions it implements, its configuration schema and its dependencies. The deployment supplies connection and credential references. A search provider that requires a database extension reports whether that extension is available.
2. **Bind it for a project.** The workflow definition references a versioned capability with typed inputs, outcomes and any external effects. The project chooses an available, compatible provider and configuration for each required contract. Activation checks the bindings and records the resolved revisions in the release. If one is missing, the author sees which step needs it and the previous release remains active. Enabling a provider makes it available to the project. A person or agent still needs a current grant to use it. A new release can select another provider for future runs. [Definition format and release selection](software-factory-model-reference.md#definition-format)
3. **Invoke it under the actor's authority.** The core records the run, visit, attempt and stable operation key, checks current grants, and dispatches typed input. The provider returns a result, a request for input, a failure or a receipt as its contract permits. The core validates the response against the current attempt and records the exact evidence and provenance. A finding supplies evidence. The core advances the visit when its rule is satisfied. An authorized agent can submit a decision through the same command as a person. [Actors and delegation](software-factory-application-model.md#people-and-agents-as-actors)
4. **Recover the same work.** If the pinned provider goes offline, the core shows which visit is waiting and applies its timeout or retry rule. A retry uses the original operation key. If an external action may already have succeeded, the provider looks up its receipt or reports an unresolved outcome. A late worker cannot complete a superseded attempt. The browser can still open previously committed history under the reader's current permissions. [Recovery contract](software-factory-model-reference.md#runtime-contract)

## A release review

The Delivery workflow asks for relevant evidence on candidate B, invokes the project's review agent, then waits for a decision. These are illustrative bindings for one release.

| Workflow step | Contract | Provider for this release |
| --- | --- | --- |
| Find evidence for B | `evidence.search@1` returns authorized record IDs and source revisions for a query | Native PostgreSQL text search |
| Investigate the release criteria | `agent.run@1` starts the pinned agent with its brief and permitted tools, and returns a cited finding or an open question | LangGraph.js runner on a TypeScript worker |
| Decide whether B can ship | A core decision rule checks the eligible reviewer, the candidate revision and the required evidence | The person or agent holding the review grant submits the command |

Suppose search finds a passing check for A. The review agent cites it and asks for the check on B. The question and the eventual answer survive a worker restart. If a team later needs better ranked search, it can install a `pg_search` provider and bind it in a new release. The same workflow can consume its results if they satisfy the contract. An existing run keeps its original binding. Existing citations still resolve to their exact records. Switching agent harnesses follows the same rule and also requires the full PostgreSQL session history and resume guarantees. [Agent harness trial](research/agent-harnesses.md)

The first architecture check is to run that workflow with an initial provider, pause it, and activate a second release with another provider for the same contract. Confirm that the old and new runs invoke their pinned providers, that a missing dependency prevents activation, and that revoking the actor's grant prevents a pending action. This exercises the boundary before investing in plugin distribution or a general-purpose loader.
