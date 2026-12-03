# Records, references and write rules

Orchestra stores workflow definitions, execution history and evidence in one typed graph. A record identifies a particular revision or occurrence. A reference names its relation and pins an exact target. [Logical schema and single-primary keys](model.dbml)

![A decision cites an exact interpretation. The schema below shows how that citation and a retry are stored, with the lease and outbox of the durable runtime. Every key starts with the stream, and the dashed arrows are links the core checks.](diagrams/core-erd.svg)

## Record definitions

| Record | Identity and invariant |
| --- | --- |
| `Project` | A scope for workflow configuration. A project is the project declaration that opens its own stream, so it is a record and has no table of its own. Its kind is fixed in the declaration, and its display name is a record that a rename replaces. Each run uses the release selected in one project at admission. |
| `Stream` | One history, with a stable ID and an append counter. It opens with a stream declaration that names its project. A name is an optional label that the project's stream binds to it. An authored definition, source object, work item or run can each have a stream. A project can use a shared journal for facts that need no history of their own. |
| `Record` | One assertion, revision or occurrence in one stream, with a unique position within that stream. Storage, the API and the SDK name it by its record address, its stream ID and record ID together. It has a pinned type revision, an access set, a recording time and a typed value for local data. A source timestamp can differ from its recording time. |
| `Reference` | One target under a named relation on an exact source record. Source, relation and zero-based ordinal are its primary key. Source and target each name a record by its address. Two records can point to the same target. A type can give an ordered relation several slots, or declare an unordered set whose targets must be distinct. |
| `Hold` | One record's exclusive use of a value in a namespace of its own stream. The primary key is the combination of stream, namespace and value. A record can have several holds. |

Code names a record `NewRecord` before an append and `StoredRecord` after it, which avoids TypeScript's `Record` type.

### Types

Every record pins an exact type revision. A type is itself a stream of records. The stream opens with a type declaration, which gives the type an identity across its revisions. Each later record in the stream is a type revision, which code names `TypeRevision`. A parent link or a relation rule names a type by its declaration.

Type, property and check are themselves types under the bootstrap type, which pins itself. The core vocabulary is the types, properties and checks the core ships, and the core reads it through this one mechanism, so the four tables need no columns for it. Its fixtures hold one file per stream, and each file validates against the vocabulary schema. [Vocabulary schema](examples/vocabulary/vocabulary-v1.schema.json) · [Types](examples/vocabulary/types) · [Properties](examples/vocabulary/properties) · [Checks](examples/vocabulary/checks)

Each type revision carries a definition. Its `parent` reference names at most one parent declaration, so a vocabulary's types form one tree. A rule that names a type also admits records of its subtypes.

A subtype inherits its parent's value schema and relation rules. It may add fields and relations. It may only tighten what it inherits: fewer target types, a narrower count, fewer allowed values. The core checks a record against its own type's value schema with every object closed, so a field the type doesn't declare is refused. When a rule reads the record as an ancestor type, the core decodes the value against the ancestor's schema and drops the fields the ancestor doesn't declare. A record of a subtype is therefore valid as its parent, and every core rule on the parent applies to it. In Effect, the first check decodes with `onExcessProperty: "error"` and the second with `onExcessProperty: "ignore"`.

A type revision holds its records' value schema as JSON Schema in its `value` field. Every object in it is closed with `additionalProperties: false`, and it uses only the keywords of the [schema profile](examples/workflow-authoring/schema-profile-v1.json), so the core translates it to Effect Schema and back without change. A type whose records set state has a `state` field, which holds its state declaration. [State keys](#state-keys)

### State keys

A state declaration names the state key's namespace, and the value fields and single-slot relations that form the key. The union requires at least one field or relation. For a relation, the key uses the target's record ID, so a record stores that ID once, as a reference.

```ts
const StateDeclaration = Schema.Union([
  Schema.Struct({ namespace: Schema.NonEmptyString, fields: Schema.NonEmptyArray(Schema.NonEmptyString),
                  relations: Schema.optionalKey(Schema.NonEmptyArray(Schema.NonEmptyString)) }),
  Schema.Struct({ namespace: Schema.NonEmptyString, relations: Schema.NonEmptyArray(Schema.NonEmptyString) }),
]);
```

Publication refuses a declaration that names a relation whose rule doesn't have `min: 1` and `max: 1`. A completion command has the value `{}` and a `visit` reference to visit 5, so it sets the state key `complete-visit` for visit 5. [Current state](#current-state)

The core types that set state, and the value fields and relations that form each key:

| Type | Value fields | Namespace | Key fields | Key relations |
| --- | --- | --- | --- | --- |
| grant | `role`, `kind` | `grant` | `role` | `actor` |
| start command | `workKind` | `start` | none | `brief` |
| completion command | none | `complete-visit` | none | `visit` |
| outcome | `outcome` | `outcome` | none | `command` |
| visit state | `state` | `visit` | none | `visit` |
| project name | `name` | `project-name` | none | `project` |
| stream name | `name` | `stream-name` | `name` | none |
| name release | `name` | `stream-name` | `name` | none |

A stream-name record and a name-release record share the `stream-name` namespace, so the newest record under a name says whether a stream holds it. [Stream names](#stream-names)

## Current state

The current state for a state key is the stream's newest record under that key. The storage provider finds it with one lookup on the index over `(stream_id, state_key, position desc)`. Orchestra keeps no separate current-state table, so the history stays the only store and nothing needs rebuilding. A correction or revocation is an ordinary append of a newer record under the same key, so the next read after its commit sees it. The index starts with the stream ID, the distribution column, so each lookup reaches one shard. A grant held in another writer's stream is one routed read. [State keys](#state-keys)

When the storage provider appends a record, it writes the state key into the record's `state_key` column from what the record's type declares. A writer can't choose a key the type doesn't declare, and a record whose type sets no state has no state key.

A reader derives pending, confirmed, obsolete and unresolved status from the newest command and outcome records under their state keys. No record stores a status.

A view across many streams, such as the review inbox or search, is a projection updated after commit. A projection may lag, and it can be rebuilt from the history. Authorization, source access and the durable runtime never read a projection.

## Field guide

The example reference in the diagram says that assessment 2 cites interpretation 4 as its first citation. The relation `cites` gives the reference its meaning. The source and target identify records. The ordinal distinguishes this citation from the next one. The examples below abbreviate UUIDs with names such as `assessment-2`. PK marks the column or combination of columns that uniquely identifies a row. FK marks a column that must point to an existing row. Database columns are snake_case, such as `stream_id`, and value fields and relation keys are camelCase, such as `workKind` and `recordedBy`.

### Stream

A stream gives one history a stable address. The release workflow's revisions form one stream. Each run of that workflow has its own stream of events.

| Field | Example | What it tells you |
| --- | --- | --- |
| **Stream.id** | `run-42` | The stable UUID for this history. Every event recorded in this run refers to this ID. |
| **Stream.last_position** | `7` | The position of the last committed append. It starts at 0 for an empty stream. The storage provider increments it in the same transaction that inserts the next record. |

Stream keeps only what history can't hold: its identity and its append counter. Its project, its name and every other fact about it are records. Engineering preparing a change, Security approving it and Operations deploying it all produce records in the same run history. Its ID stays stable through those handoffs, and so does its name unless someone renames it.

### Projects and streams

A project is the project declaration that opens its own stream. The declaration's value is `{kind}`, where the kind is `system` or `work`. It is fixed in the declaration, and only the system project may publish types, properties and checks. The display name is a project-name record in the project's stream with a `project` relation to the declaration. Its state key is `project-name` for that project, so a rename appends a record and the newest one gives the name. Two projects can have the same name.

Every other stream opens with a stream declaration, a record of the stream type with the value `{}` and a `project` relation to its project's declaration. That includes the streams of types, properties and checks, so a type stream's type declaration follows its stream declaration. The stream declaration is at position 1, and the same append adds the stream's first access set, which the declaration's `access` reference names. [Consistency at the write boundary](#consistency-at-the-write-boundary)

These are the first records of Delivery's stream and of run 42's stream. Short IDs stand for record IDs. Each declaration's access set is at position 2 of its stream, and the relations column leaves out every record's `access` and `recordedBy` references.

```text
stream    position  record            type          value                relation
delivery  1         project-delivery  project       {"kind":"work"}      none
delivery  3         delivery-name-1   project-name  {"name":"Delivery"}  project → project-delivery
run-42    1         run-42-stream     stream        {}                   project → project-delivery
delivery  9         run-42-name       stream-name   {"name":"runs/42"}   stream → run-42-stream
```

### Stream names

A stream's name is a label. A stream-name record in the project's stream binds a name to a stream through its `stream` relation, and a name-release record frees the name. Both have the value `{name}`, and both set the state key `stream-name` for that name, so the newest record under a name says whether a stream holds it. A name can be a single word or contain several segments, such as `workflows/security/release`. The shell looks up the whole string. Slashes are a naming convention, and access rules apply independently of prefixes.

The project's stream serializes every name change in the project, because each one appends to that stream and an append waits for the one before it. The core refuses a stream-name record whose name the newest record under that key gives to another stream. A rename appends a name-release for the old name and a stream-name record for the new one in one append.

A name-release also has a `stream` relation to the stream whose name it frees. A stream's current name is the newest stream-name or name-release record in the project's stream whose `stream` relation targets that stream's declaration. Storage reads it through the `(target_id, relation)` index of Reference, filtered to the project's stream. If the newest one is a name-release, the stream has no name.

### Creating a stream

Creating a stream takes two commits. The first appends the stream declaration and its access set to the new stream, under a stream ID the shell mints. The second appends the stream-name record to the project's stream. A name is an optional label, so a crash between the commits or a refused name leaves a stream that is valid but unnamed. The caller retries the binding or picks another name.

A target stream holds the operations on one target of a capability. Its ID is `uuidv5(project, capability, target key)`, where project is the project's stream ID, so every run that names the same target reaches the same stream without a lookup. It has no name binding. The first append to a target stream declares it. When two runs declare the same target stream at once, `Stream.id`'s primary key refuses the second, and that run's retry finds the stream and appends to it. [Workflow runtime contract](#workflow-runtime-contract)

### The bootstrap transaction

One bootstrap transaction creates the system project. It appends:

1. The bootstrap type, which pins itself.
2. The types that its other records pin: type, stream, project, project-name, actor and access set.
3. The system project's declaration and its project-name record.
4. A system actor.
5. The stream declaration and the first access set of each of the system project's streams.

Every record the transaction appends, the system actor's included, has a `recordedBy` reference to the system actor, the same way the bootstrap type pins itself. Its records reference each other, and the database checks the targets at commit. The core vocabulary's other types, properties and checks, and the system streams' names, follow in later appends.

### Record

| Field | Example | What it tells you |
| --- | --- | --- |
| **Record.id** | `assessment-2` | The identity of this exact assessment. With the stream ID it forms the record's primary key. Every reference, type pin and hold names a record by both. The storage provider mints it as a UUIDv7. |
| **Record.stream_id** | `run-42` | The history to which the assessment belongs. With the record ID, it forms the record's address. |
| **Record.position** | `7` | The number the storage provider assigned to this record when it incremented the stream counter. Its position stays fixed as the counter advances. Causal references explain which earlier events it depends on. |
| **Record.type_stream_id**, **type_id** | `assessment-type`, `assessment-type-v1` | The address of the type revision that defines this version of an assessment. Its schema tells the core which value fields and outgoing relations to accept, including `outcome` and `cites`. |
| **Record.recorded_at** | `2026-11-26 14:06 UTC` | When the shell committed the assessment. An observation can separately preserve the time the source sent a message. |
| **Record.value** | `{"outcome":"met"}` | The local properties of this assessment, stored as `jsonb` and validated against its type. A project can define an assessment with a different outcome vocabulary. The citation points to another record and lives in a Reference row. |
| **Record.state_key** | empty | The key that its type's state declaration builds. An assessment sets no state, so it has none. [State keys](#state-keys) |

A record's address is its stream ID and record ID together, written `streams/<stream-uuid>/records/<record-uuid>` in the API, the SDK, browser links and exports. The API and the SDK name every record by its address and return every record with it. No API or link accepts a record ID alone, because routing needs the stream once history is sharded. The storage port names a record by its address too. Every table carries the stream in its keys, so an address that names the wrong stream finds no record, and a hold that names one is refused by a foreign key. [Scaling past one primary](scaling.md#1-key-history-by-stream-id)

```ts
const StreamId = Schema.UUID.pipe(Schema.brand("StreamId"));
const RecordId = Schema.UUID.pipe(Schema.brand("RecordId"));
const RecordAddress = Schema.Struct({ stream: StreamId, id: RecordId });
```

A record's `access` reference points to an access-set record in the same stream, which lists the access references a reader must pass. An access reference names an authority by the connection's record address, together with a resource key that only the authority's provider interprets. Orchestra's own grants use the project as the authority and the run stream as the resource. The access-set record carries no access of its own, and only the core reads it. A stream appends a new access-set record only when its set changes, so many records share one. The core checks every reference in the set when it uses the record. [Evidence access](agents-and-evidence.md#evidence-access)

A reader bookmarks a committed position. Timestamps alone can miss an event stamped before another transaction but committed after it.

### Reference

| Field | Example | What it tells you |
| --- | --- | --- |
| **Reference.source_stream_id**, **source_id** | `run-42`, `assessment-2` | The source record where the arrow starts. The reference lives with its source's history. |
| **Reference.relation** | `cites` | A short key that the source record's pinned type revision declares. The assessment type's relation rule for `cites` resolves the key to the property that defines what the source says about the target. |
| **Reference.ordinal** | `0` | Which slot this target occupies among this assessment's `cites` links. A second citation uses slot 1. The type determines whether their order has meaning. |
| **Reference.target_stream_id**, **target_id** | `run-42`, `interpretation-4` | The exact record the arrow reaches, here the interpretation the assessment used. The core refuses a target address that names no record. The target can sit in another stream, on another shard, so no foreign key covers it. [Scaling step 1](scaling.md#migration) |

A stream position orders records in a history. An ordinal distinguishes links on one record. Assessment 2 can occupy position 7 in run 42 and have two citations at ordinals 0 and 1.

A property is a record that defines what a relation means. The core resolves a reference's relation through the relation rule in its source record's pinned type revision, including the rules that revision inherits, and reaches the rule's property. A claim names a property as its predicate. Claims and references therefore share one vocabulary. [Relation rules](#relation-rules)

### Hold

| Field | Example | What it tells you |
| --- | --- | --- |
| **Hold.stream_id** | `run-42` | The stream within which the hold applies, which is always the stream of the record that holds it. The database refuses a hold whose record is in another stream. A run's stream is the scope for completing one of its visits. A target stream is the scope for a publication that spans runs. |
| **Hold.namespace** | `complete-visit` | The name of the uniqueness rule. A first reminder for the same visit uses its own namespace, `first-reminder`. |
| **Hold.value** | `visit-5` | The value held under this rule. A completion command holds the ID of the visit it completes. |
| **Hold.record_id** | `command-9` | The record in that stream that holds the value. A matching retry retrieves the same command. |

A retry can supply `run-42`, `complete-visit` and `visit-5` even if it never received the command ID. That tuple retrieves `command-9`, and the database refuses a second hold on that tuple. The command can have additional identifiers. The provider's receipt establishes what happened when a command requested an external action.

### Lease and outbox

Two more tables serve the durable runtime. Neither is history, and neither is one of the five entities. Like `Stream.last_position`, they hold what an append-only history can't.

A lease is one worker's claim on a stream. It has a holder, an expiry and a fence, a counter that grows with every claim and is kept after a release. Storage checks the holder and the fence inside every append the engine makes. An outbox row names a record and the time its follow-up work is due. The append that writes the record writes the row, and the worker that handles it removes the row in its own append. Both tables are keyed by stream, so they move with their stream's shard. Their columns follow the prototype of [#61](https://github.com/JimLundin/orchestra/issues/61) and must be checked against it. [Workflow runtime contract](#workflow-runtime-contract)

## From message to decision

The following are record kinds and reference relations. A project can present them to its users as its own review process.

| Record in the example | Local data | References that carry its meaning |
| --- | --- | --- |
| Source capture | Message revision key, content digest or protected locator | Connector scope and capture type |
| Observation | Message passage, source time and collection details | Source capture, author, optionally the target snapshot or provider attempt |
| Claim | Applicable time and any literal value | Exact subject snapshot, predicate property revision, object snapshot when applicable |
| Interpretation | When the interpretation was made | Claim, observation, interpreter and stance revision |
| Decision and assessment | Answer, criterion outcome and rationale | Decision refers to the expected visit, grant, target and assessments. Each assessment cites the exact evidence it used. |
| Transition | Observed occurrence key, rule key and time | Authorizing decision when present, consumed visits and opened visits through their causal links |

For a concrete citation, the reference rows can look like this. Short IDs stand for record IDs, and each relation shown occupies ordinal zero.

```text
source record      relation      target record
decision-8         assessment    assessment-2
assessment-2       cites         interpretation-4
interpretation-4   observation   observation-9
interpretation-4   claim         claim-3
interpretation-4   stance        supports-v1
interpretation-4   interpreter   actor-6
claim-3            subject       spec-B
visit-5            expected      spec-B
decision-8         visit         visit-5
observation-9      source        teams-message-v2
```

Causality must survive forks, joins and repeated visits. For example, record `visit.openedBy` on each new visit and `transition.consumes` on a firing transition for each consumed visit. These references can be written without changing an earlier visit. Stream position orders writes within one history. It cannot establish causality across branches or streams. A stale reply remains an observation even when the expected snapshot or grant check fails.

## Workflow runtime contract

The durable runtime is part of Orchestra. A run is `effect/workflow` code on an engine that stores every step as a record in the run's stream. Each activity, durable timer and awaited signal is one record, and a hold keeps it unique. A resumed run replays the stored results and runs only the steps that have none. An agent's turn is a sequence of activities in its run, one for each model call and one for each tool call. The engine keeps no state outside the records. It never decides who may act. The core owns authorization, citations and effect identity. [#61](https://github.com/JimLundin/orchestra/issues/61)

The shell appends the accepted decision, its assessments, their citations, the completion command and an outbox record for the wakeup in one transaction. A wakeup is due at a time, and a timer, such as a reminder's deadline, is a wakeup due later. A worker claims the lease on a stream that has a due wakeup, or whose lease expired without a release. Each lease has a fence, a counter that grows with every claim. Every append the engine makes carries the holder and the fence, and storage checks both inside the append transaction, so a worker that lost its lease can't write. A claim appends a record, so a takeover shows in the run's history. Activities run at least once. After a crash the next worker repeats a step that has no stored result, so a run can wake more than once. Each wakeup goes through the core again, which decides from the visits the shell loads. A run stays pinned to the release it started on until it ends. [#59](https://github.com/JimLundin/orchestra/issues/59)

A visit can be authorized while still waiting. The completion command holds a key in the run's stream for completion of that visit. A competing command for the same visit cannot commit under that key. A reader derives pending, confirmed, obsolete or unresolved status from the command and correlated outcome records. It reads the newest of each under their state keys. [Current state](#current-state)

Before calling an external provider, the shell appends an operation record to the target's stream, and the operation record holds its operation key there. A target stream's ID is `uuidv5(project, capability, target key)`. The capability contract declares which invoke inputs form the target key, and the core derives the stream from them. [Creating a stream](#creating-a-stream) The operation key combines the capability revision, the target key and the addresses of the exact input records, so two runs that publish the same revision to the same target reach the same operation. The first append to a target stream declares it. Then the run appends its attempt to its own stream in a second commit, citing the operation. If the shell stops between the two commits, a retry reaches the same hold and recovers the operation record. Retries write attempts referring to that operation. If the provider applied the effect but lost the reply, reconcile using its idempotency facility or receipt lookup. A hold in Orchestra cannot guarantee that a remote provider performed an effect once. If the outcome is ambiguous, preserve that state.

## Consistency at the write boundary

The storage provider increments the stream's counter and inserts its records, outgoing references and applicable holds in one transaction. Records in one append may reference each other in any order. Every foreign key to Record is `DEFERRABLE INITIALLY DEFERRED`, so the database checks the targets at commit. A failed append rolls back the counter. A concurrent append to the same stream waits for the committed position. Independent streams can append concurrently.

The pilot database enforces unique stream positions, one target per numbered relation slot, one holder per held value, and that a reference's source and a hold's record are in their own stream. The core enforces that a reference's target and a record's type exist, which the database can't once they can sit on another shard. Records are never deleted, so a target that existed at append still exists. The core also enforces the relation rules and checks of each record's pinned type revision, actor authority and source access. A matching retry recovers the committed outcome. A conflicting request fails. [Scaling past one primary](scaling.md#3-check-constraints-across-writers) says how these rules hold as the store grows.

Corrections, revisions and revocations append new records. A reader finds current state, such as the current grant or the newest activation, by its state key. [Current state](#current-state) A reader's permission to view a decision is checked separately from permission to view its source. [Evidence access](agents-and-evidence.md#evidence-access)

### Relation rules

A type revision declares its relations under `relations`, each with a relation rule. A relation rule gives the property, the target types, the minimum and maximum count, whether slots are ordered or distinct, and a message. The property and the target types resolve through reference rows from the type revision, as a workflow revision resolves its capability relations. A record may use only the relations its type revision declares, including inherited ones. Every relation rule names at least one target type. Role names only authority, such as the role a step allows to act and a grant's role.

For example, the value of the decision type revision holds:

```json
{
  "definition": "An answer to a visit's question, made under a grant.",
  "subtyping": "open",
  "value": {
    "type": "object",
    "properties": {
      "answer": {
        "type": "string",
        "minLength": 1
      },
      "rationale": {
        "type": "string",
        "minLength": 1
      }
    },
    "required": ["answer", "rationale"],
    "additionalProperties": false
  },
  "relations": {
    "assessment": {
      "property": "assessment.property",
      "targets": ["assessment.target"],
      "min": 1,
      "max": null,
      "slots": "distinct",
      "message": "A decision cites at least one assessment."
    },
    "visit": {
      "property": "visit.property",
      "targets": ["visit.target"],
      "min": 1,
      "max": 1,
      "slots": "ordered",
      "checks": ["visit.check"],
      "message": "A decision answers exactly one open visit."
    },
    "subject": {
      "property": "subject.property",
      "targets": ["subject.target"],
      "min": 1,
      "max": 1,
      "slots": "ordered",
      "checks": ["subject.check"],
      "message": "A decision is about exactly one subject, the one its visit expects."
    },
    "reviewer": {
      "property": "reviewer.property",
      "targets": ["reviewer.target"],
      "min": 1,
      "max": 1,
      "slots": "ordered",
      "message": "A decision names exactly one reviewer."
    },
    "grant": {
      "property": "grant.property",
      "targets": ["grant.target"],
      "min": 1,
      "max": 1,
      "slots": "ordered",
      "checks": ["grant.check"],
      "message": "A decision is made under exactly one current grant."
    },
    "access": {
      "property": "access.property",
      "targets": ["access.target"],
      "min": 1,
      "max": 1,
      "slots": "ordered",
      "message": "A decision names exactly one access set."
    },
    "recordedBy": {
      "property": "recordedBy.property",
      "targets": ["recordedBy.target"],
      "min": 1,
      "max": 1,
      "slots": "ordered",
      "message": "A decision names exactly one actor that recorded it."
    },
    "delegation": {
      "property": "delegation.property",
      "targets": ["delegation.target"],
      "min": 0,
      "max": 1,
      "slots": "ordered",
      "message": "A decision cites at most one delegation."
    }
  }
}
```

Its reference rows map `assessment.property` to a property revision, `assessment.target` to the assessment declaration, `reviewer.target` to the actor declaration and `visit.check` to a check revision. A subtype's revision also has a `parent` row to its parent's declaration. [Decision type](examples/vocabulary/types/decision.json)

A relation key that ends in `.*` names a relation family. Its rule applies to every relation whose key starts with the text before the asterisk, and it counts each matching relation's slots separately. The workflow type declares the family `uses.*`, so an author names each capability, predicate or stance the workflow uses, such as `uses.publish`, and each such relation has at most one target. [Workflow type](examples/vocabulary/types/workflow.json)

A check is a named rule that depends on current state, such as a live visit or a current grant. A relation rule names a check, and the core runs its logic. The logic stays in the core until [#7](https://github.com/JimLundin/orchestra/issues/7) settles how a reader finds current state.

### Refusal reports

When the core refuses a command, it returns a refusal report. The report names the type revision, the relation or value path, the offending target address, the relation rule or check, and the rule's message. An agent and a reviewer read the rule the core applied. [Refusals in an agent's turn](agents-and-evidence.md#working-with-an-agent-in-orchestra)

## Document store commit

The document store holds the primary sources Orchestra cites. A document stream holds a record per immutable revision. Its manifest names the exact byte version, media type, length and SHA-256 digest. An authorized reader can cite that record or a page or byte range within it. Every download, range request and search snippet uses the current source-access policy. A newer upload gets a new revision.

A document commits without a transaction shared with storage. The shell stages the object in the document store and checks its length and SHA-256 digest. Then the shell appends the revision record that cites the object. If the append fails, the object stays uncited, and the document store collects uncited objects later. It retains every cited object version. A reader reaches an object only through a revision record. The object store provider follows this protocol. It writes each object once under a key built from the project and the SHA-256 digest, so a second upload of the same bytes finds the existing object. The revision's manifest names the digest algorithm and value, length, media type, store binding and object key, and the provider's version ID when it has one. A citation names the revision record and an optional page or byte range, never a key or URL. Moving bytes between stores copies objects and changes the binding, and no cited record changes.

Each upload has a staging row in storage with its digest, start time and state. The document store collects an uncited object once it is older than the database's recovery window, so a database restored to an earlier point still finds every object it cites. The bucket's versioning with Object Lock or soft delete covers at least the same window. The shell serves every download and range read and checks current source access on each request. A presigned URL would keep working after a revocation until it expired. A target with no object store can bind a provider that keeps the bytes as ordered `bytea` chunks in PostgreSQL. [#14](https://github.com/JimLundin/orchestra/issues/14)
