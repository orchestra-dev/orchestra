# Orchestra

Orchestra runs project agents and the workflows in which people and agents participate. The field guide defines Project, Stream, Record, Reference and Reservation. The workflow model defines revisions, runs, visits and attempts. [Core entities](docs/records.md#record-definitions) · [Workflow entities](docs/workflow-domain-model.md)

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

A port that the deployment configuration binds for every project: storage, the document store, the workflow runtime, the agent runner and the secret store.

## Environment

One isolated deployment of Orchestra, such as the pilot or one customer's. It has its own cloud account or premises, cluster, database, object store and secret store, and shares no data with another environment.

## Deployment target

The kind of place an environment runs, such as AKS on Azure or K3s on a customer's premises. Each deployment target has its own values file for the chart.
_Avoid_: target, which names the external operations on one capability in a target stream

## Management plane

The service we run that creates, upgrades and tears down environments. It holds no customer data.

## Secret store

The deployment port that gives a provider a secret when it uses it, such as a model API key, for a provider that can't use federated identity. A cloud's secret service is its provider on that cloud, and a Kubernetes Secret is the local default.

## Plugin

A versioned package that supplies one or more providers.

## Workflow runtime

The deployment port that wakes a run at or after a time. The shell calls it, and it delivers each wakeup and timer to the shell at least once. It never reads storage and keeps no copy of run state.

## Outbox

The records an append writes for work that happens after commit, such as a wakeup. The shell reads them through the storage port and calls the workflow runtime, so the commit needs no transaction shared with the runtime.

## Session port

The core's commands that an agent runner uses to append its session log. The session port is the authoritative session log, and a runner's checkpoints are the provider's own state.

## Agent definition

A project's versioned instructions, model selection and tool contracts for a named agent.

## Agent session

One conversation between a running agent and its participants, including the model turns and tool results the runner needs to continue the work.

## Actor

A participant with a stable identity to whom Orchestra can grant authority and attribute an action. A person and a named agent can each be an actor. A connector has an actor identity for the observations it submits.

## Delegation

Authority for an actor to perform a defined action on behalf of another actor. Orchestra records who acted and whose authority they exercised.

## Record address

A record's stream ID and record ID together, written `streams/<stream-uuid>/records/<record-uuid>`. Every citation, type pin and reservation names a record by its address. A record ID alone addresses nothing.
_Avoid_: record UUID, as the name of a record's address

## Target stream

The stream in a project that holds the external operations on one target of a capability, named `targets/<capability>/<target-key>`. Each operation reserves its operation key there, so runs that request the same effect reach the same operation.

## Access set

The access references a reader must all pass before Orchestra discloses a record. An access reference names an authority and a resource key that only the authority's provider interprets. A session record's access set grows with everything the session has read.

## Source access port

The port that asks an authority whether an identity can read a resource now. A connector's plugin supplies the provider for its authority. A reader is denied when any authority denies or doesn't answer.

## Evidence

The observations and interpretations a decision can cite. Evidence access is the check a reader passes before Orchestra discloses any of them.

## Interpretation

A record that reads one observation as supporting or contesting a claim. It names the claim, the observation, the interpreter and the stance.
_Avoid_: evidence record
