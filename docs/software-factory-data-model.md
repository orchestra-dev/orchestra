# Software factory architecture and data model

[Open the two-page overview (PDF)](diagrams/software-factory/software-factory-diagrams.pdf)

## Architecture

Project definitions specify which rules apply. The factory checks those rules against evidence and records what an authorized actor decided. Its workflow adapter delivers the decision to the exact task waiting in Flowable.

[![Versioned rules and evidence sources feed the factory. The adapter exchanges commands and task history with Flowable; workers claim tasks and return results.](diagrams/software-factory/architecture.png)](diagrams/software-factory/architecture.png)

For the pilot, deploy the factory application, Flowable service and workers separately. The factory and Flowable can share one PostgreSQL server with separate schemas. Store large artifacts by reference.

## Core data model

In this example, an owner requests a change to an importer specification and later approves revision B in Teams. Each row identifies the records involved and one field you can follow in the schema.

| Records and key field | Relationship | Example in run R8 |
| --- | --- | --- |
| `DefinitionRelease`, `DefinitionActivation`<br>`DefinitionActivation.release_id` | An activation selects one release and its engine deployment for new runs. | The project activates delivery v3, which requires the owner's approval. |
| `WorkItem`, `WorkRevision`<br>`Run.work_revision_id` | One item can have several briefs. Each run pins the revision it will address. | Work item W17 asks for a revised importer spec. Run R8 uses brief 2. |
| `Run`, `StepVisit`<br>`StepVisit.run_id` | A run pins its activation. Each arrival at a step creates a separate visit. | After changes to spec A, visit V2 waits for review of spec B. |
| `Observation`, `Claim`, `Evidence`<br>`Evidence.observation_id` | Evidence links a source observation to the claim it supports, qualifies or contradicts. | A Teams reply supports the claim that the owner approved B. |
| `Decision`, `Assessment`, `Citation`<br>`Decision.target_revision_id` | A decision names the actor, grant and target. Its assessments cite the evidence used. | Decision D5 records the owner's approval of B at visit V2. |
| `EngineCommand`, `Transition`<br>`EngineCommand.target_visit_id` | One completion command targets one visit. The adapter records the transition once it observes it. | D5 can be accepted while the command to complete V2 is still pending. |
| `Operation`, `Attempt`<br>`Attempt.operation_id` | One operation keeps its key across attempts. An attempt can record the provider's receipt. | After a lost reply, a worker looks up the existing receipt for publishing B. |

The [technical reference](software-factory-model-reference.md) covers adapter contracts, source access, retries and factory evaluation. The [full schema](software-factory-model.dbml) gives every field, foreign key and uniqueness constraint.
