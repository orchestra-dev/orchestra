# Workflows, plugins and evidence

Orchestra stores a workflow revision, a visit to a step and an interpretation of evidence as typed records in PostgreSQL. Each record has an immutable ID, a value and a position in a stream. Named references connect exact records across streams.

## What the author publishes

The YAML example shows the authoring form. Step keys, operations and routing rules live inside one workflow record's value. Publication validates the graph and resolves its named roles to exact record IDs. The project release binds each capability to a provider. [Example YAML and validation rules](software-factory-model-reference.md#definition-format)

![Delivery's active release routes a request to workflow revision 3. Inside its value, review waits and release invokes publish. The approved rule connects the two steps. Named references pin owner-approved@1, supports@1 and publish@2.](diagrams/software-factory/workflow-definition-record.svg)

## How a plugin starts or resumes work

![An actor with a start grant can submit a brief. A proposed project trigger can turn a connector delivery into the same admission request. An expected reply can instead signal a particular open visit in an existing run.](diagrams/software-factory/plugin-workflow-intake.svg)

The first trial starts in the browser. The connector can submit evidence independently. Under the proposed trigger binding, redelivery recovers the original admission. [Admission and trigger proposal](software-factory-model-reference.md#plugin-intake-and-triggers)

A worker claims the start command, loads the pinned revision and opens a visit to `review`. A wait survives a worker restart. An invoke step dispatches the bound provider and records its outcome against the attempt.

## How plugins produce and use evidence

A Teams connector uses its write grant to submit a message revision and passage. Orchestra records the connector's identity and source access reference. A review agent searches or reads by record ID through Orchestra, subject to its grant and the effective reader's current source access. It can submit an interpretation. The evidence type requires one observation, claim, stance and interpreter.

![A decision refers to a visit and an assessment. The assessment cites an evidence record linking an observation, claim, stance and interpreter. The observation points to the Teams reply and the claim identifies candidate B. A confirmed transition points back to its authorizing decision.](diagrams/software-factory/plugin-evidence-records.svg)

## What the application shows

The workspace overlays actual visits on the run's pinned step graph. A citation about A leaves B's review open. When the evidence matches B and the reviewer has the grant, the shell commits the core's accepted decision, citations and wakeup together. The view can show **approved, awaiting transition** until the runtime records the release visit opening. A reader can follow the citation to the exact Teams reply while their access permits.

[Core and plugin interfaces](diagrams/software-factory/workflow-plugins.svg) · [Agent review sequence](diagrams/software-factory/plugin-release-review.svg) · [Record and reference schema](software-factory-model-reference.md#field-guide) · [Runtime contract](software-factory-model-reference.md#runtime-contract)
