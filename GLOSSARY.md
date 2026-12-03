# Orchestra

Orchestra runs project agents and the workflows in which people and agents participate. [Records, references and write rules](docs/records.md) defines streams, records, references and types. [The workflow model](docs/workflow-domain-model.md) defines workflows, runs, visits and transitions.

## Architecture

### Core

The pure part of Orchestra that decides. Given a workflow revision, open visits, grants and cited records, it accepts or refuses a command and says what to commit or dispatch. It checks records against their types, authority, citations and published workflows.
_Avoid_: factory, publisher

### Shell

The part of Orchestra that loads the core's inputs through ports, commits what the core accepts and dispatches work to providers.

### Port

A contract the core owns for work done outside it, such as storage, the secret store, source access or a capability.

### Provider

An implementation of a port. Any provider can be replaced without replacing the others.

### Plugin

A versioned package that supplies one or more providers, such as a connector's source access provider.

### Capability

A versioned contract for an external effect that a workflow step invokes, such as `publish@2`. A project's configuration binds it to a provider.

### Source access port

The port that asks an authority whether an identity can read a resource now. A reader is denied when any authority denies or doesn't answer.

### Secret store

The port that gives a provider a secret when it uses it, such as a model API key. A cloud's secret service is its provider on that cloud, and a Kubernetes Secret is the local default.

### Durable runtime

The engine that drives a run from its pinned workflow revision and runs its agent sessions. Everything it must not repeat after a crash is a step record in the run's stream.
_Avoid_: workflow runtime port

### Lease

One worker's claim on a run stream while it works on it.

### Outbox

The rows an append writes for work due after commit, such as a provider call or a timer.

### Agent runner

What runs an agent's session. Each model call and tool call is a step record of the run.

## Data model

### Stream

One history, with a stable ID and an append counter. A project, a type, a property, a workflow, an actor and a run each have one.

### Record

One immutable assertion, revision or occurrence at a position in a stream. It pins its type revision, names its recorder and its access set, and holds a typed value.

### Record address

A record's stream ID and record ID together, written `streams/<stream-uuid>/records/<record-uuid>`. The API, the SDK and storage name every record by its address.
_Avoid_: record UUID, as the name of a record's address

### Reference

One link from a source record to an exact target record under a relation.

### Relation

The name a reference gives its link, such as `cites`. It resolves to a property through the source's type revision.
_Avoid_: role, which names authority

### Type

A stream of type revisions. Each revision holds a definition, the JSON Schema of its records' values, a relation rule per relation and an optional state declaration. Types are defined at runtime, and the type type's first revision pins itself.

### Subtype

A type with one parent type. It inherits its parent's schema and relation rules and may only tighten them. A rule that names a type also admits its subtypes.

### Property

A record that defines what a relation means. An interpretation names a property as its predicate, so references and claims share one vocabulary.

### Relation rule

A type revision's rule for one relation: the property, the target types, the minimum and maximum count, any checks and a message. A key ending in `.*` declares a relation family.

### Check

A named rule in the core that reads current state: `live-visit`, `expected-subject` or `current-grant`. A relation rule names the checks that apply to it.

### Refusal report

What the core returns when it refuses a command: the type revision, the relation or value path, the offending target address, the rule or check, and its message.

### State key

The key a record sets, built from the value fields and single-slot relations its type declares, such as a grant's role and actor. The current state for a key is the stream's newest record under it.

### Expected position

The position an append's caller read in the stream. Storage refuses the append if the stream has moved, so the core always decides against the state it read.

### Project

A stream whose first record is a project record holding its name. Its grants and configuration live in its stream.

### Configuration

The record in a project's stream that lists the workflow revisions new runs use and binds their capabilities to providers. The newest one is current.

### Actor

A person, named agent or connector with a stable identity, to whom a project grants roles and to whom Orchestra attributes records. A named agent's actor revisions hold its instructions, model and tools.

### Grant

A project's grant of a role to an actor, or its revocation. The newest grant record for an actor and role says whether it is current.

### Access set

The access references a reader must all pass before Orchestra discloses a record. Each names an authority and a resource key. A session's step records carry the access of everything the session has read.

## Workflows and evidence

### Workflow

A stream of workflow revisions. A revision holds steps and the rules between them and never changes once published.

### Run

One execution of a workflow revision, in a stream of its own. Its admission pins the configuration and workflow revision it started under.

### Visit

One arrival at a step in a run. It is open until a transition consumes it.

### Transition

The firing of a rule. It consumes visits, names the decision that authorized it, and the visits it opens name it.

### Step

One durable unit of the engine's work, such as a model call, tool call, timer or awaited signal, stored under its step key.

### Operation and attempt

An operation is a run's request for an external effect under a stable key. An attempt records one call's outcome and receipt.

### Observation

A captured source passage, with its source connection, revision and locator.

### Interpretation

A record that reads one observation as supporting or contesting a claim: a predicate about a subject.
_Avoid_: evidence record

### Decision

An answer to a visit, made under a grant, citing the interpretations or observations it relied on.

### Evidence

The observations and interpretations a decision can cite.

## Deployment

### Environment

One isolated deployment of Orchestra, such as the pilot or one customer's. It has its own cloud account or premises, cluster, database, object store and secret store, and shares no data with another environment.

### Deployment target

The kind of place an environment runs, such as AKS on Azure or K3s on a customer's premises. Each deployment target has its own values file for the chart.

### Management plane

The service we run that creates, upgrades and tears down environments. It holds no customer data.
