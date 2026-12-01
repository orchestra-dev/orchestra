# Orchestra

Orchestra runs project agents and the workflows in which people and agents participate. The field guide defines Project, Stream, Record, Reference and Hold. The workflow model defines revisions, runs, visits and attempts. The vocabulary document defines types, properties and checks. [Core entities](docs/records.md#record-definitions) · [Workflow entities](docs/workflow-domain-model.md) · [Vocabulary](docs/vocabulary.md)

## Core

The pure part of Orchestra that decides. Given a workflow revision, open visits, grants and cited records, it accepts or refuses a command and says what to commit or dispatch. It checks authority, citations and published workflows.
_Avoid_: factory, publisher

## Shell

The part of Orchestra that loads the core's inputs through ports, commits its decisions and dispatches attempts to providers.

## Port

A contract the core owns for work done outside it. Each port is defined by messages that can be serialized, so its provider can run in the same process or in another language.

## Provider

An implementation of a port. Any provider can be replaced without replacing the others.

## Capability

A port that a workflow declares and a project release binds to a provider and configuration, such as `publish@2`. A run keeps the bindings of its release.

## Deployment port

A port that the deployment configuration binds for every project: storage, the document store and the secret store.

## Secret store

The deployment port that gives a provider a secret when it uses it, such as a model API key, for a provider that can't use federated identity. A cloud's secret service is its provider on that cloud, and a Kubernetes Secret is the local default.

## Environment

One isolated deployment of Orchestra, such as the pilot or one customer's. It has its own cloud account or premises, cluster, database, object store and secret store, and shares no data with another environment.

## Deployment target

The kind of place an environment runs, such as AKS on Azure or K3s on a customer's premises. Each deployment target has its own values file for the chart.
_Avoid_: target, which names the external operations on one capability in a target stream

## Management plane

The service we run that creates, upgrades and tears down environments. It holds no customer data.

## Plugin

A versioned package that supplies one or more providers.

## Durable runtime

The part of Orchestra that runs workflow runs and agent turns as `effect/workflow` code. Its engine stores every step as a record in the run's stream and keeps no state outside the records. A worker holds a lease on a run while it works, and the fence on every append refuses a worker that lost the lease.
_Avoid_: workflow runtime port

## Lease

One worker's claim on a stream while it works on it. Each claim raises the lease's fence, and storage refuses an append that carries an older fence.

## Outbox

The records an append writes for work that happens after commit, such as a wakeup. A worker claims a run that has a due wakeup, so the commit needs no transaction shared with anything outside storage.

## Agent runner

What runs an agent's turns. The built-in agent runner calls a model through `effect/ai`, and each model call and tool call is a durable step of the run. A plugin can host another agent runtime, which reaches every tool through Orchestra and writes its session log through the typed API.

## Session log

The records of an agent's turns in its run's stream: inputs, model responses, tool calls, results, errors and refusals. It is the authoritative log, and an agent runtime's own checkpoints are its private state.
_Avoid_: session port

## Agent definition

A project's versioned instructions, model selection and tool contracts for a named agent.

## Agent session

One conversation between a running agent and its participants, including the model turns and tool results the runner needs to continue the work.

## Actor

A participant with a stable identity to whom Orchestra can grant authority and attribute an action. A person and a named agent can each be an actor. A connector has an actor identity for the observations it submits.

## Delegation

Authority for an actor to perform a defined action on behalf of another actor. Orchestra records who acted and whose authority they exercised.

## Project declaration

The record that opens a project's stream and is the project. Its value holds the project's kind, `system`, `vocabulary` or `work`, which can't change. A project-name record in the same stream gives its display name.
_Avoid_: Project table, project row

## Stream declaration

The record at position 1 of every stream except a project's, with a `project` relation to its project's declaration. A type stream's type declaration comes after it.

## Stream name binding

A stream-name record in a project's stream that gives one of the project's streams a name. The newest stream-name or name-release record under a name says whether a stream holds it. A stream without a binding is valid and unnamed.
_Avoid_: stream name column

## Record address

A record's stream ID and record ID together, written `streams/<stream-uuid>/records/<record-uuid>`. The API and the SDK name every record by its address, so a citation can reach the writer that holds its target once history is sharded. Storage names a record by its address too, and every table carries the stream in its keys, so an address that names the wrong stream finds no record.
_Avoid_: record UUID, as the name of a record's address

## State key

The key of the state a record sets, built from the value fields and single-slot relations that its type declares, such as a grant's role and actor. The current state for a key is the stream's newest record under it. [Current state](docs/records.md#current-state)

## Target stream

The stream in a project that holds the external operations on one target of a capability. Its ID is `uuidv5(project, capability, target key)`, so runs that name the same target reach it without a name. Each operation holds its operation key there, so runs that request the same effect reach the same operation.

## Access set

The access references a reader must all pass before Orchestra discloses a record. An access reference names an authority and a resource key that only the authority's provider interprets. A session record's access set grows with everything the session has read.

## Source access port

The port that asks an authority whether an identity can read a resource now. A connector's plugin supplies the provider for its authority. A reader is denied when any authority denies or doesn't answer.

## Evidence

The observations and interpretations a decision can cite. Evidence access is the check a reader passes before Orchestra discloses any of them.

## Interpretation

A record that reads one observation as supporting or contesting a claim. It names the claim, the observation, the interpreter and the stance.
_Avoid_: evidence record

## Vocabulary

The types, properties and checks that give records their meaning. Orchestra ships the core vocabulary. Each customer's vocabulary is proposed by an agent and published after review.

## Type declaration

The first record in a type's stream. It gives the type an identity that lasts across its revisions. Rules and parent links name a type by its declaration, and a record pins an exact type revision.

## Subtype

A type with one parent type. A rule that names a type also admits records of its subtypes.

## Taxonomy

A vocabulary's types, each with its definition and its parent, forming one tree.

## Ontology

What a vocabulary adds to its taxonomy: properties, the rules on each type's relations, and checks.

## Vocabulary project

The project that holds a customer's vocabulary. The customer's other projects reference its types. The core vocabulary lives in Orchestra's system project.

## Vocabulary snapshot

A record that lists the exact revision of every type, property and check that a vocabulary publishes at once. A working project's release references a snapshot, and each run pins it at admission.

## Property

A record that defines what a relation means. A reference's relation resolves to a property through its source record's pinned type, and a claim names a property as its predicate.

## Relation

The name a reference gives the link from its source record to its target, such as `cites`. It resolves to a property through the source's type revision.
_Avoid_: role, which names authority

## Relation rule

A type revision's declaration for one of its relations: the property, the target types, the minimum and maximum count, whether slots are ordered or distinct, and a message. A key ending in `.*` declares a relation family, whose rule applies to every relation with that prefix. A subtype inherits its parent's relation rules and may only tighten them.

## Check

A named rule that depends on current state, such as a live visit or a current grant. A relation rule can name a check, and the core runs its logic.

## Refusal report

What the core returns when it refuses a command: the type revision, the relation or value path, the offending target address, the relation rule or check, and the rule's message. An agent receives it as its tool result, and the run's durable history records it.

## Hold

One record's exclusive use of a value in a namespace of its stream, such as the completion command's hold on `complete-visit/visit-5` in run 42. A retry that names the same stream, namespace and value finds the holder.
_Avoid_: reservation
