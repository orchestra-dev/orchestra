# Orchestra stack

```mermaid
flowchart LR
    browser["Browser"] --> api
    agent["Agent runner"] --> api
    connector["Connector"] --> api
    subgraph shell["Shell"]
        api["Typed API"] --> core["Core · decides"]
        engine["Engine · runs and steps"] --> core
    end
    shell --> storage[("Storage · PostgreSQL")]
    shell --> secrets["Secret store"]
    shell --> access["Source access"]
    engine --> capability["Capability provider · publish@2"]
```

Orchestra has a pure core and a shell around it. The core decides: it checks authority, citations, records against their types, and published workflows, then says what to commit or dispatch. The shell loads the core's inputs through ports, commits what the core accepts and dispatches work to providers. One typed API is the only way in, for the browser, agents and connectors alike. [#59](https://github.com/JimLundin/orchestra/issues/59)

A port is a contract the core owns, and a provider implements it. The deployment binds storage, the secret store and source access for every project. A project's configuration binds each capability its workflows use, such as `publish@2`. Providers are TypeScript modules wired in at startup.

| Part | Pilot provider | Responsibility in the pilot |
| --- | --- | --- |
| Browser | React, TypeScript and Vite | Lets a person build a workflow, direct an agent and review a candidate with its evidence. On reconnect, it reads the committed history after its saved position. |
| Shell | Node.js, TypeScript and Effect | The API authenticates each actor. The shell loads the pinned workflow, open visits, grants and evidence for the core and appends what it accepts. [Appending](records.md#appending) |
| Storage | PostgreSQL 18 through Drizzle | One PostgreSQL 18 primary with no replicas, as a single Citus node that holds every shard. [#37](https://github.com/JimLundin/orchestra/issues/37) It holds every stream, the lease and the outbox, and is the only provider with a connection to Orchestra's database. Orchestra code uses a typed ORM or query builder for database access. [Scaling past one primary](scaling.md) |
| Secret store | The target's secret service, or a Kubernetes Secret | The shell reads a provider's secret, such as a model API key, at use. [#44](https://github.com/JimLundin/orchestra/issues/44) |
| Durable runtime | `effect/workflow` on an Orchestra engine | One engine drives a run from its pinned workflow revision and stores each durable step as a record in the run's stream. It keeps no tables of its own beyond the lease and outbox. [#61](https://github.com/JimLundin/orchestra/issues/61) · [Workflow runtime contract](records.md#workflow-runtime-contract) |
| Agent runner | `effect/ai`, built in | Runs a session with the agent's instructions, model and tools. Each model call and tool call is a step record of the run. |

## Capabilities

A workflow references the versioned capabilities its steps invoke. A project's configuration binds each one to a provider and its settings, and a run keeps the configuration it was admitted under. A provider returns outcomes to the shell and reaches Orchestra only through the typed API. A connector submits observations through it, and its plugin supplies the source access provider for its authority. [Evidence access](agents-and-evidence.md#evidence-access) Model and tool calls run outside database transactions.

## Recovery

[Backups and restore](deployment.md#backups-and-restore) says how an environment archives its database and restores it into a fresh cluster.

## Qualification

The pilot still needs the browser-to-agent recovery test. [#17](https://github.com/JimLundin/orchestra/issues/17) Interrupt a tool call after the provider acts, resume on a fresh worker, and reopen the exact result from the browser. Exercise a revoked grant and a retry with a lost reply. The [pilot results](verification/README.md#pilot-on-one-primary) record what the earlier trials covered.

[Deploying Orchestra](deployment.md) says how the pilot and every other environment are deployed.
