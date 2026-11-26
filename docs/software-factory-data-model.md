# Software factory architecture and data model

[Open the architecture graph and ERD (two-page PDF)](diagrams/software-factory/software-factory-diagrams.pdf)

## Architecture

The solid arrows follow a request or input. A project publishes a definition release. Its pinned rule and the evidence gathered by scoped source connectors meet at the decision handler. An authorized decision produces a durable command addressed to the exact Flowable visit waiting for it.

[![Project rules and source evidence meet at the decision handler. The adapter sends commands to Flowable. Task history, provider receipts and verification results return on separate paths.](diagrams/software-factory/architecture.png)](diagrams/software-factory/architecture.png)

The dashed arrows carry outcomes back. Flowable can confirm that the visit advanced. The delivery provider can confirm that publication happened. A worker records that receipt against the operation and can supply new observations for the next decision.

For the pilot, deploy the factory application, Flowable service and workers separately. The factory and Flowable can share one PostgreSQL server with separate schemas. Store large artifacts by reference.

## Core data model

The ERD shows 18 core entities and selected relationships from the full schema. Each box lists its keys and identifying fields. Crow’s feet mark the many side of a relationship, circles mark optional participation, and bars mark one. Both fields in `Citation` belong to its primary key.

[![Crow's-foot ERD connecting release and work revisions to runs, decisions to assessments and cited evidence, and operations to provider attempts. Primary and foreign keys appear inside each entity.](diagrams/software-factory/core-erd.png)](diagrams/software-factory/core-erd.png)

**Follow one approval.** A `Decision` can target the `SubjectRevision` for spec B. Its `Assessment` cites `Evidence` through a `Citation`. The evidence joins the claim that the owner approved B to the `Observation` of the owner's Teams reply. The factory commits the decision and its `EngineCommand` together. The adapter records the `Transition` after Flowable advances the visit. Between those events, the owner has approved B and the engine is still waiting.

The [technical reference](software-factory-model-reference.md) covers adapter contracts, source access, retries and factory evaluation. The [full schema](software-factory-model.dbml) lists all 42 entities, complete composite keys and constraints.
