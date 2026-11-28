# Software factory model reference

Workflow and evidence have different write rules. The factory admits a run under a pinned workflow. The runtime opens visits and reports transitions. Evidence intake records source revisions, observations and interpretations that authorized runs can share. A decision checks authority and cites the interpretation used for a specific visit. The proposed five-table store gives both components immutable identities and named references. Its suitability depends on enforcing the write rules below. [Domain architecture and ERD](software-factory-data-model.md) · [DBML](software-factory-model.dbml)

## Record definitions

| Record | Identity and invariant |
| --- | --- |
| `Project` | A named scope for workflow configuration. Its ID stays stable when its name changes. Each run uses the release selected in one project at admission. |
| `Stream` | One named history. Its ID is stable and its full name is unique within the project. An authored definition, source object, work item or run can each have a stream. A project can use a shared journal for facts that need no history of their own. |
| `Record` | One assertion, revision or occurrence with a globally addressable ID and unique position within its stream. It has a pinned type, access reference, recording time and a typed value for local data. A source timestamp can differ from its recording time. |
| `Reference` | One target in a named role on an exact source record. Source, role and zero-based ordinal are its primary key. The target is a foreign key to a record. Two records can point to the same target. A type can give an ordered role several slots, or declare an unordered set whose targets must be distinct. |
| `Reservation` | One record has exclusive use of a value in a stream and namespace. The primary key is the combination of scope, namespace and value. A record can hold several reservations. |

A stream keeps an identity stable across revisions. A record gives one revision an address. A reference can point to a relationship by targeting the record that asserts it. For example, evidence with a stance and an interpreter is a record. Citing it requires just a reference. The slot is sufficient until the relationship itself needs an independent history or provenance.

The project groups streams in a shared namespace. Activation records select its configuration. The factory checks current grants and source permissions on each action and read. Writers in different runs can reserve values in the same scope. This lets a successor run find the publication its predecessor requested. A connector can also reserve a provider-issued identifier for a record. The five tables are a design choice for these guarantees. Other physical encodings are possible.

A document revision is a `Record` in its document stream. A citing `Reference` targets that revision. Its manifest identifies the exact bytes, length and digest. A later upload creates another revision. The storage adapter owns the object locator or physical chunk rows. [Document storage and authorization](software-factory-postgres.md#documents-and-binary-evidence)

## Names in the ERD

Neo4j calls the two ends of a directed relationship *nodes* and gives the relationship a *type*. Apache TinkerPop calls the connected elements *vertices* and *edges* and gives an edge a *label*. In the ERD, `assessment-2` and `evidence-4` are nodes. The arrow between them is an edge whose label is `cites`. In this example, the target identifies a particular interpretation of a Teams reply. An assessment can still cite that reading after another reader disputes it. [Neo4j graph concepts](https://neo4j.com/docs/getting-started/appendix/graphdb-concepts/) · [Apache TinkerPop reference](https://tinkerpop.apache.org/docs/current/reference/#mergeedge-step)

| Current table | Where the name comes from | Recommended vocabulary |
| --- | --- | --- |
| **Project** | The factory's name for a workflow configuration scope. | Use **Project** for workflows and rules configured together. Several teams can participate in one run. |
| **Stream** | Event stores use *stream* for an ordered history. KurrentDB calls its entries *events*. | Keep **Stream**. The factory also stores revisions of definitions in streams. [KurrentDB concepts](https://docs.kurrent.io/getting-started/concepts) |
| **Record** | A storage name. A graph reader sees a node. The factory uses the same table for a published workflow, an observation and an event in a run. | Keep **Record** for the stored revision or occurrence. Call it a node when explaining a traversal. |
| **Reference** | A factory name for a directed edge. The source record's type declares the roles that its outgoing edges may use. | Prefer **Edge**. With fields called `source_id`, `role` and `target_id`, the citation reads in order. |
| **Reservation** | The factory's name for reserving a scoped value for one record. It covers both operation uniqueness and external identifiers. | Use **Reservation**. The name describes the exclusive assignment that the database enforces. |

The diagram uses the current schema names. For the proposed **Edge** rename, `source_id` would clarify which end of the edge `Reference.record_id` identifies.

## Field guide

The four values pictured in the ERD say that assessment 2 cites interpretation 4 as its first citation. The role `cites` gives the edge its meaning. The source and target identify records. The ordinal distinguishes this citation from the next one. The examples below abbreviate UUIDs with names such as `assessment-2`. PK marks the column or combination of columns that uniquely identifies a row. FK marks a column that must point to an existing row.

### Project

| Field | Example | What it tells you |
| --- | --- | --- |
| **Project.id** | `project-delivery` | The stable UUID for this configuration scope. Streams continue to refer to it if the display name changes. |
| **Project.name** | `Delivery` | The display name. The schema allows projects with the same name. |

### Stream

A stream gives one history a stable address. The release workflow's revisions form one stream. Each run of that workflow has its own stream of events.

| Field | Example | What it tells you |
| --- | --- | --- |
| **Stream.id** | `run-42` | The stable UUID for this history. Every event recorded in this run refers to this ID. |
| **Stream.project_id** | `project-delivery` | The project in which this stream is named. Run 42 uses Delivery's active configuration at admission. |
| **Stream.name** | `runs/42` | The full lookup name within the project. The database enforces uniqueness on `(project_id, name)`. |
| **Stream.last_position** | `7` | The position of the last committed append. It starts at 0 for an empty stream. The writer increments it in the same transaction that inserts the next record. |

A name can be a single word or contain several segments, such as `workflows/security/release`. The factory looks up the whole string. Slashes are a naming convention. Access rules apply independently of prefixes.

Engineering preparing a change, Security approving it and Operations deploying it all produce records in the same run history. Its ID and its lookup name remain stable through those handoffs.

### Record

| Field | Example | What it tells you |
| --- | --- | --- |
| **Record.id** | `assessment-2` | The identity of this exact assessment. Another decision can cite it later. |
| **Record.stream_id** | `run-42` | The history to which the assessment belongs. |
| **Record.position** | `7` | The number assigned to this record when the writer incremented the stream counter. Its position stays fixed as the counter advances. Causal references explain which earlier events it depends on. |
| **Record.type_id** | `assessment-type-v1` | The ID of the record defining this version of an assessment. Its schema tells the factory which fields and outgoing roles to accept, including `outcome` and `cites`. |
| **Record.recorded_at** | `2026-11-26 14:06 UTC` | When the factory recorded the assessment. An observation can separately preserve the time the source sent a message. |
| **Record.access_ref** | A reference to Engineering's access rules | What the factory consults to check the reader's current access. The schema declares a text field. The format, resolver and handling of source permission changes are open design decisions. The factory must verify permission when it uses the record. |
| **Record.value** | `{"outcome":"met"}` | The local properties of this assessment, validated against its type. A project can define an assessment with a different outcome vocabulary. The citation points to another record and lives in a Reference row. |

**What does position add?** If a reader always reloads the full history, it can sort by recording time. A reader that resumes from a bookmark needs an order in which earlier entries cannot become visible after later ones. In the example, a writer timestamps an approval before it commits. A test commits first. A reader that saves the test's timestamp skips the approval on its next read. Serializing appends within the stream makes the test position 7 and the approval position 8. A store that already provides a durable cursor in commit order could supply this guarantee directly. [Timeline of both reads](diagrams/software-factory/position.png) · [Download the step-through example and open it in a browser](diagrams/software-factory/position.html)

### Reference

| Field | Example | What it tells you |
| --- | --- | --- |
| **Reference.record_id** | `assessment-2` | The source record where the arrow starts. |
| **Reference.role** | `cites` | What the source says about the target. The assessment type declares this role. |
| **Reference.ordinal** | `0` | Which slot this target occupies among this assessment's `cites` links. A second citation uses slot 1. The type determines whether their order has meaning. |
| **Reference.target_id** | `evidence-4` | The exact record the arrow reaches, here the interpretation the assessment used. |

A stream position orders records in a history. An ordinal distinguishes links on one record. Assessment 2 can occupy position 7 in run 42 and have two citations at ordinals 0 and 1.

### Reservation

| Field | Example | What it tells you |
| --- | --- | --- |
| **Reservation.scope_id** | `run-42` | The stream within which the reservation applies. A run can supply the scope for completing one of its visits. A shared project stream can supply the scope for a publication that spans runs. |
| **Reservation.namespace** | `complete-visit` | The name of the uniqueness rule. A first reminder for the same visit uses its own namespace, `first-reminder`. |
| **Reservation.value** | `visit-5` | The value reserved under this rule. A completion command reserves the ID of the visit it completes. |
| **Reservation.record_id** | `command-9` | The record that holds the reservation. A matching retry retrieves the same command. |

A retry can supply `run-42`, `complete-visit` and `visit-5` even if it never received the command ID. That tuple retrieves `command-9`. The command can have additional identifiers. The provider's receipt establishes what happened when a command requested an external action. [The same lookup in a native graph](software-factory-data-model.md#what-a-native-property-graph-would-store)

## Definition format

### How people and agents compose a workflow

The browser builder and the project agent edit the same draft through Orchestra's core contract. **A draft can be incomplete. Every accepted edit must be valid.** The proposed interface offers typed operations to add a wait, add a capability invocation and connect steps under a rule. The browser renders their inputs as controls. The agent receives the same input requirements as tool arguments. An approved MCP interface can expose these operations under the external actor's grants.

```mermaid
flowchart LR
    ui["Browser builder"] --> edit["Core checks the proposed edit"]
    agent["Agent tool call"] --> edit
    edit -->|valid edit| draft["Saved draft revision"]
    edit -->|invalid edit| error["Field and reason for repair"]
    draft -->|publish this revision| check["Core checks the whole workflow and current authority"]
    check -->|passes| published["Published workflow revision"]
    check -->|needs work| error
```

| What the author does in Delivery | What Orchestra checks |
| --- | --- |
| Add a wait named `review`. Pause and resume later. | Accept the edit and return the new draft revision. A draft can contain a step that still needs a connection. Only a published revision can be selected for a run. |
| Add an invoke step named `release`. Select `engineering/capabilities/publish@2` for its `publish` role. | Offer accessible capability revisions. Require a capability on this operation and check the selected target's kind and the actor's access. Save the step and its role together. |
| Connect `review` to `relase` under the approval rule. | Offer the draft's step keys. If a caller supplies the typo, reject the edit as a unit. Return a diagnostic such as `unknown_step` at `/outputs/0`, with the supplied key and the available choices. The author can retry with `release`. |
| Publish the selected draft. | Check the complete graph, including entry and completion criteria, against its pinned workflow type. Resolve references and check current permissions at commit. A successful publication creates the immutable revision a project release can select. |

An edit names the draft revision its author saw. If another actor has since edited it, return a conflict so the author can read the new graph before retrying. The same rule covers a person and an agent editing together. A preview can evaluate the proposed route on sample inputs before publication. For Delivery, check that approval for candidate B opens its release step and approval for another candidate leaves B waiting. [Release definition](examples/workflow-authoring/release.json) · [Revision and visit identities](workflow-domain-model.md#one-lifecycle-in-delivery)

### How Orchestra declares workflow types

**Workflow definitions are JSON documents. Orchestra uses the latest published JSON Schema dialect as the basis for a versioned authoring profile.** On 28 November 2026 the official specification lists Draft 2020-12 as current and labels its successor unreleased. Profile v1 pins the 2020-12 dialect URI. A later dialect or a wider set of allowed keywords can be adopted in a new profile after compatibility checks. Published type revisions retain the dialect and profile used to admit them. [Current specification](https://json-schema.org/specification) · [Dialect identification](https://json-schema.org/draft/2020-12/json-schema-core#section-8.1.1)

### Which schema features Orchestra admits

Plugin authors could also declare types in TypeSpec and generate a schema for admission. The release workflow trial measures where that output matches the current contract. [Authoring Orchestra types in TypeSpec](research/workflow-type-authoring.md)

The profile applies to **schemas** supplied for installation. The workflow schema applies to **definitions** submitted from the editor, an agent or a JSON file. Draft 2020-12 recommends treating unknown keywords as annotations. Orchestra rejects unsupported keywords at schema admission so an author sees an error if they use a constraint Orchestra cannot enforce. Allowed keywords keep their standard meanings. [Machine-readable profile v1](examples/workflow-authoring/schema-profile-v1.json) · [Standard keyword handling](https://json-schema.org/draft/2020-12/json-schema-core#section-4.3.1)

| Profile v1 permits | Scope |
| --- | --- |
| `$schema`, `$id`, `$defs` | The root schema declares the pinned dialect. It can name the schema and define local reusable schemas. |
| `type`, `const`, `enum`, `required`, `minLength`, `properties`, `propertyNames`, `additionalProperties`, `items`, `oneOf` | The shape checks used for workflow fields, maps, lists and operation variants. Boolean subschemas such as `additionalProperties: false` are allowed. |
| `title`, `description` | Annotations for authors and editors. |
| `$ref` | A direct reference to a named root definition, such as `#/$defs/step`. V1 accepts acyclic local references and checks every target, including those in unused definitions. Definition names use letters, digits, dots, underscores or hyphens. |

Keyword checks descend through subschemas. A literal in `const` or `enum` and a field name in `properties` remain ordinary data. External references, nested dialect or base-URI changes, and additional vocabularies fail admission. The trusted profile is itself written using the full base dialect. [Meta-schemas](https://json-schema.org/draft/2020-12/json-schema-core#section-4.3.4) · [Static references](https://json-schema.org/draft/2020-12/json-schema-core#section-8.2.3.1) · [Schema loading](https://json-schema.org/draft/2020-12/json-schema-core#section-9.1.2)

### How a workflow is checked

The workflow schema covers the wait, invoke and approval constructs in the Delivery example. The first command checks a schema against the dialect and Orchestra's profile. The second reads a workflow definition using Orchestra's trusted workflow schema and checks its graph. [Workflow schema v1](examples/workflow-authoring/workflow-v1.schema.json) · [Release definition](examples/workflow-authoring/release.json)

```sh
cd docs/examples/workflow-authoring
uv run validate.py --check-schema workflow-v1.schema.json
uv run validate.py release.json
```

| Check | Example |
| --- | --- |
| **Schema** | An invoke step requires a `contract_role`. A wait step accepts only its `operation`. Unknown fields and operations fail validation. |
| **Local graph** | The validator looks up every rule endpoint in this revision's steps and every referenced role in its `references`. Changing the destination from `release` to `relase` fails this check. |
| **Publication** | The publisher selects the trusted schema, repeats structural and graph validation, then resolves exact catalog revisions, target types and permissions. For example, the declared `approval` role refers to a predicate. An invoke step using it as a capability passes the local checks and must be rejected at publication. |

The local command exercises the first two checks. Successful publication stores steps and rules in `Record.value`, pins the workflow type in `Record.type_id`, and writes a `Reference` row for each resolved role slot. Workers interpret the pinned revision. [JSON Schema specification](https://json-schema.org/draft/2020-12)

A type record pins a schema for the local value and declares allowed reference roles, their cardinalities, target types and permitted scopes. Type declarations use the same history mechanism as workflows. Installation creates one trusted meta-schema record with its own ID in `type_id`. Its value identifies the supported schema language by immutable digest. Other type records refer to the installed meta-schema revision. Only the trusted bootstrap path can introduce a self-typed record.

For example, the evidence type declares one claim, one observation, one stance and one interpreter. Those role names and cardinalities are local schema data. References on the type record identify the accepted target-type revisions. A single validator can check a new project type using the same rules. A built-in operation, such as completing a visit, additionally enforces its execution and authority guarantees.

Publication checks the schema dialect, role declarations, resolved dependencies, unique local member keys, endpoints, conditions, capabilities and permissions. The factory rejects a workflow whose rule names an absent step. Reusing an existing wait, predicate, schema shape or provider contract takes data. Supporting a new interpreter operation, permission mechanism or external protocol requires code. Predicate meanings, evidence stances and observation formats can all vary by project.

## Workflow selection

Each project has an activation stream. Its newest committed activation selects a prepared release. The release maps the brief's work kind to an exact workflow revision through a named reference, for example `route.request`. Missing routes prevent admission. The admission transaction reads a consistent activation and writes the run's first record and start command. The first record pins the activation, brief and workflow. A run can reference an authorized workflow published in another project.

If work has a selected current brief, record the selection explicitly. The newest draft need not be the selected brief. Restoring a previous configuration for future runs appends an activation. Changing a live run's procedure creates a successor run that refers to the predecessor and the authorizing decision. Previous references remain exact.

### Plugin intake and triggers

A person, named agent or plugin acting under a start grant can submit a brief through the admission command. Evidence intake has its own grant. In the first trial the browser starts the run and the second host submits evidence.

**Proposed event trigger.** A project can include a trigger binding in a release. For example, it could map a Teams review request on an approved connection to a brief of kind `request`, with the candidate revision as its subject and the source observation as its origin. The connector submits the delivery once through Orchestra's intake contract. The shell evaluates the binding under a named actor's current authority. A match requests ordinary admission through the project's work-kind route. With no matching binding, the observation remains available to authorized readers.

Persist the delivery and pending trigger evaluation together. For a start, evaluate the binding and admit the run against the same activation in one transaction. Reserve the connection, delivery identity and logical trigger in project scope. Record which activation was evaluated even if no binding matched. Redelivery then recovers the recorded outcome across release changes. An expected reply uses the correlation recorded by the waiting run to signal its exact question or visit under its pinned workflow. Recheck the actor's grant, expected revision and open visit before accepting the signal. A duplicate or late reply can retain its source history without advancing the visit again.

## From message to decision

The following are record kinds and reference roles. A project can present them to its users as its own review process.

| Record in the example | Local data | References that carry its meaning |
| --- | --- | --- |
| Source capture | Message revision key, content digest or protected locator | Connector scope and capture type |
| Observation | Message passage, source time and collection details | Source capture, author, optionally the target snapshot or provider attempt |
| Claim | Applicable time and any literal value | Exact subject snapshot, predicate revision, object snapshot when applicable |
| Evidence | When the interpretation was made | Claim, observation, interpreter and stance revision |
| Decision and assessment | Answer, criterion outcome and rationale | Decision refers to the expected visit, grant, target and assessments. Each assessment cites the exact evidence it used. |
| Transition | Observed occurrence key, rule key and time | Authorizing decision when present, consumed visits and opened visits through their causal links |

For a concrete citation, the reference rows can look like this. Short IDs stand for immutable record IDs and each role shown occupies ordinal zero.

```text
source record   role          target record
decision-8      assessment    assessment-2
assessment-2    cites         evidence-4
evidence-4      observation   observation-9
evidence-4      claim         claim-3
evidence-4      stance        supports-v1
evidence-4      interpreter   actor-6
claim-3         subject       spec-B
visit-5         expected      spec-B
decision-8      visit         visit-5
observation-9   source        teams-message-v2
```

Causality must survive forks, joins and repeated visits. For example, record `visit.opened_by` on each new visit and `transition.consumes` on a firing transition for each consumed visit. These references can be written without changing an earlier visit. Stream position orders writes within one history. It cannot establish causality across branches or streams. A stale reply remains an observation even when the expected snapshot or grant check fails.

## Three cases that test the boundary

| Case | What the project defines | What the factory must establish | What a reader can verify |
| --- | --- | --- | --- |
| An approval names spec A while the visit expects B. | The owner must approve the exact spec under review. | At decision time, follow each citation used to satisfy the approval rule to the claim's subject and predicate. Check the approving actor's grant, the expected revision and the live visit in this run. | The message about A remains available as evidence about A. The attempted approval cannot authorize this visit. |
| Two interpretations disagree about the same claim. | The review policy decides whether to hold, escalate or reopen the work. | Evidence intake appends each interpretation with its own stance and provenance. An assessment pins the interpretation it used. | A reader can see the disagreement and recover the evidence cited by the earlier decision, subject to current access rules. |
| A publication request loses its acknowledgment. | The release workflow defines what provider result counts as success and what to do if the outcome stays uncertain. | Dispatch reserves one operation key. Each submission or lookup records its own attempt. Reconciliation seeks provider evidence for that operation and the claimed effect. | The history distinguishes a request, a lost reply and a confirmed effect. If the provider cannot establish what happened, the outcome remains unresolved. |

## Runtime contract

Prepare a release, start an admitted run, inspect live visits, signal one exact visit and read correlated history. The runtime owns live progression. The factory owns authorization, citations and effect identity. A local implementation can commit progression and its receipt in one transaction. A remote implementation reconciles uncertain commands against durable runtime history.

A visit can be authorized while still waiting. Write the decision, assessments, evidence references and completion command atomically. Reserve a key in the run scope for completion of that visit. A competing command for the same visit cannot commit under that key. A reader derives pending, confirmed, obsolete or unresolved status from the command and correlated outcome records. A ready-to-send queue can be maintained transactionally or rebuilt from these records.

Before calling an external provider, reserve the operation key in a stream in the project shared by successor runs. Retries write attempts referring to that operation. If the provider applied the effect but lost the reply, reconcile using its idempotency facility or receipt lookup. A unique factory key cannot guarantee that a remote provider performed an effect once. If the outcome is ambiguous, preserve that state. [Execution trials](research/workflow-engine-comparison.md)

## Scoring as a workflow

A scoring workflow pins a rubric and requests a grading capability. Its input brief refers to the exact patch. A grading attempt produces an observation about that patch with the report as its source, for example `{"passed":4,"total":5}`. A retry is another attempt on the same operation. A separate planned repetition has its own brief and can later have a run. A blocked repetition can finish without a grade. A later release decision can cite an interpretation of the result. [Worked reference in the research](research/configurable-software-factories.md#how-warp-evaluates-changes-to-the-factory)

## What happened to the 28 entities?

| Previous entities | Representation in the proposed store |
| --- | --- |
| Project | The project identifies a workflow configuration scope. Actor and grant records express authority. |
| Item, Brief, Subject, Snapshot | A stream identifies the continuing item or subject. A brief or capture is an exact record in it. A selected-brief record can name the current choice. |
| Definition, Release, Deployment, Activation, Binding | Versioned definition and release records have typed references. Preparation, activation and provider binding have their own records because their times, target or authority differ. |
| Run, Visit, Transition | A run stream starts with admission. Visits and transitions are occurrences in the stream. Causal references distinguish arrivals, loops and joins. |
| Actor, Grant | A stable actor stream has identity records. Grant issuance and revocation are independently ordered facts. Decide using the exact grant and check its current validity at dispatch. |
| Decision, Assessment, Citation | Decision and assessment records retain outcomes and authority. Citation is an assessment's repeated reference to evidence. |
| Operation, Attempt, Command | Their logical types persist. Reservations identify previously committed requests. Attempts, confirmations and provider receipts append distinct facts. |
| Connection, Delivery | A protected connection configuration has revisions. A delivery record claims a provider delivery key in the connection's scope. Direct reads and delivered observations retain their different provenance. |
| Claim, Observation, Evidence | Independently addressable typed records for an assertion, an observation and an interpretation linking the two. |
| Link, Finding | To link continuing items, use their immutable identity records as endpoints. An independently asserted work link or finding is a typed relationship record. Its roles point to the two items, or to a brief and a proposed claim. |

The previous schema made many domain relationships foreign keys. Moving them into record roles retains foreign keys to targets and gives up SQL enforcement of each target's semantic kind. A read model can expose familiar tables such as current grants, open visits, unresolved operations and decision evidence. Each view needs to be reproducible from exact records, references and reservations. [Previous 28-table schema](https://github.com/JimLundin/orchestra/blob/d1ac66a20741328d40ecc8cad53f8ae904e193e0/docs/software-factory-model.dbml) · [Research behind the distinctions](research/software-factory-model-provenance.md)

## Where the model got smaller

One history mechanism covers both revisions and occurrences. One typed record format covers definitions, observations, decisions and receipts. A reference with a declared role covers the connections among them. Most ordinary domain events require publishing a type or workflow revision. SQL schema changes are reserved for changes to how the store preserves identity, history, references, project scoping or uniqueness.

## Consistency at the write boundary

Each append updates one stream row by ID. The writer takes the returned number as the new record's position. It inserts the record and any references or reservations in the same transaction. An update that finds no stream fails the append. The following SQL is the counter update within that transaction.

```sql
UPDATE "Stream"
SET last_position = last_position + 1
WHERE id = $1
RETURNING last_position;
```

The stream row stays locked until the transaction ends. Starting at 6, a successful append commits both the counter at 7 and the record at position 7. A failed append rolls both back, so the next writer can use 7. The bootstrap record uses the same allocation rule. Only the append writer may advance the counter.

Allocating the number touches one counter regardless of the number of records already in the stream. It adds one fixed-size integer per stream. Locating the stream row, maintaining record indexes and waiting for another writer can still affect total append time. Writers to one busy stream take turns. Writers to different streams update different counters. In a PostgreSQL 16.11 check, a second writer to the same stream waited until the first committed, then received the following position. When the first writer rolled back instead, the waiting writer received the rolled-back position. An append to a different stream committed while the second writer waited.

The DBML enforces existing streams and targets, a unique position for each record within its stream, one target per numbered role slot, and one owner per scoped key. A duplicate key returns the original record only after checking the intended request matches. A conflict aborts the batch. References are sealed with their source record. A new interpretation, correction or revocation appends a new record.

The trusted writer enforces append-only history, required roles and value shape, expected target types, cross-project access, grant validity, same-run occurrence matching and key derivation. Project authors can compose the factory's execution operations. Each operation still enforces its protocol, such as one completion per visit. Do not let a workflow author bypass that check by choosing an alternative key. The write boundary must also handle competing activation and admission, and the race between dispatch and revocation. Runtime reconciliation and those concurrency guarantees require implementation tests.

Access controls apply to traversals and projections as well as the source. Permission to read a decision does not automatically disclose the Teams message it cited. Store sensitive contents by protected reference where retention requires removal. Rebuild or invalidate derived content when permissions change. A retained citation can still identify a withdrawn source subject to the project's retention rules.

The PostgreSQL-compatible fixture exercises the representation and selected write rules using sample records. The design has not been benchmarked against the 28-table alternative. Multi-hop query cost, contention in busy streams and the reliability of the trusted writer are open implementation questions.
