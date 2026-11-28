# Orchestra

Orchestra runs project agents and the workflows in which people and agents participate. The field guide defines Project, Stream, Record, Reference and Reservation. The workflow model defines revisions, runs, visits and attempts. [Core entities](docs/records.md#record-definitions) · [Workflow entities](docs/workflow-domain-model.md)

## Capability

A versioned contract for an operation that a workflow or agent may request. It defines the inputs, possible outcomes, authority and external effects.

## Plugin

A versioned software component that supplies one or more providers. A provider implements a capability contract. A project binding selects the provider and configuration a workflow release uses for that contract.

## Agent definition

A project's versioned instructions, model selection and tool contracts for a named agent.

## Agent session

One conversation between a running agent and its participants, including the model turns and tool results the runner needs to continue the work.

## Actor

A participant with a stable identity to whom Orchestra can grant authority and attribute an action. A person and a named agent can each be an actor. A connector has an actor identity for the observations it submits.

## Delegation

Authority for an actor to perform a defined action on behalf of another actor. Orchestra records who acted and whose authority they exercised.

## Evidence

The observations and interpretations a decision can cite. Evidence access is the check a reader passes before Orchestra discloses any of them.

## Interpretation

A record that reads one observation as supporting or contesting a claim. It names the claim, the observation, the interpreter and the stance.
_Avoid_: evidence record
