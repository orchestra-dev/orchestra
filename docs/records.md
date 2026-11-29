# Records, references and write rules

Orchestra stores workflow definitions, execution history and evidence in one typed graph. A record identifies a particular revision or occurrence. An edge names its role and pins an exact target. [Logical schema and single-primary keys](model.dbml)

![A decision cites an exact interpretation. The five-table schema below shows how that citation and a retry are stored.](diagrams/core-erd.svg)

## Record definitions

| Record        | Identity and invariant                                                                                                                                                                                                                                                                                                                   |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Project`     | A named scope for workflow configuration. Its ID stays stable when its name changes. Each run uses the release selected in one project at admission.                                                                                                                                                                                     |
| `Stream`      | One named history. Its ID is stable and its full name is unique within the project. An authored definition, source object, work item or run can each have a stream. A project can use a shared journal for facts that need no history of their own.                                                                                      |
| `Record`      | One assertion, revision or occurrence, addressed by its stream ID and record ID together, with a unique position within its stream. It has a pinned type, an access set, a recording time and a typed value for local data. A source timestamp can differ from its recording time.                                                       |
| `Reference`   | One target in a named role on an exact source record. Source, role and zero-based ordinal are its primary key. Source and target each name a record by its stream ID and record ID. Two records can point to the same target. A type can give an ordered role several slots, or declare an unordered set whose targets must be distinct. |
| `Reservation` | One record has exclusive use of a value in a namespace of its own stream. The primary key is the combination of stream, namespace and value. A record can hold several reservations.                                                                                                                                                     |

## Field guide

The example reference in the diagram says that assessment 2 cites interpretation 4 as its first citation. The role `cites` gives the edge its meaning. The source and target identify records. The ordinal distinguishes this citation from the next one. The examples below abbreviate UUIDs with names such as `assessment-2`. PK marks the column or combination of columns that uniquely identifies a row. FK marks a column or pair of columns that must point to an existing row.

### Project

| Field            | Example            | What it tells you                                                                                          |
| ---------------- | ------------------ | ---------------------------------------------------------------------------------------------------------- |
| **Project.id**   | `project-delivery` | The stable UUID for this configuration scope. Streams continue to refer to it if the display name changes. |
| **Project.name** | `Delivery`         | The display name. The schema allows projects with the same name.                                           |

### Stream

A stream gives one history a stable address. The release workflow's revisions form one stream. Each run of that workflow has its own stream of events.

| Field                    | Example            | What it tells you                                                                                                                                                       |
| ------------------------ | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Stream.id**            | `run-42`           | The stable UUID for this history. Every event recorded in this run refers to this ID.                                                                                   |
| **Stream.project_id**    | `project-delivery` | The project in which this stream is named. Run 42 uses Delivery's active configuration at admission.                                                                    |
| **Stream.name**          | `runs/42`          | The full lookup name within the project. The database enforces uniqueness on `(project_id, name)`.                                                                      |
| **Stream.last_position** | `7`                | The position of the last committed append. It starts at 0 for an empty stream. The storage provider increments it in the same transaction that inserts the next record. |

A name can be a single word or contain several segments, such as `workflows/security/release`. The shell looks up the whole string. Slashes are a naming convention. Access rules apply independently of prefixes.

Engineering preparing a change, Security approving it and Operations deploying it all produce records in the same run history. Its ID and its lookup name remain stable through those handoffs.

### Record

| Field                                         | Example                                  | What it tells you                                                                                                                                                                                                                      |
| --------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Record.stream_id**                          | `run-42`                                 | The history to which the assessment belongs. It is the first half of the record's address.                                                                                                                                             |
| **Record.id**                                 | `assessment-2`                           | The identity of this exact assessment within its stream. Another decision cites it by `run-42` and `assessment-2` together. The storage provider mints it as a UUIDv7.                                                                 |
| **Record.position**                           | `7`                                      | The number the storage provider assigned to this record when it incremented the stream counter. Its position stays fixed as the counter advances. Causal references explain which earlier events it depends on.                        |
| **Record.type_stream_id**, **Record.type_id** | `types/assessment`, `assessment-type-v1` | The address of the record defining this version of an assessment. Its schema tells the core which fields and outgoing roles to accept, including `outcome` and `cites`.                                                                |
| **Record.recorded_at**                        | `2026-11-26 14:06 UTC`                   | When the shell committed the assessment. An observation can separately preserve the time the source sent a message.                                                                                                                    |
| **Record.value**                              | `{"outcome":"met"}`                      | The local properties of this assessment, stored as `jsonb` and validated against its type. A project can define an assessment with a different outcome vocabulary. The citation points to another record and lives in a Reference row. |
| **Record.state_key**                          | `null`                                   | The key of the state this record sets. The assessment type sets no state, so the key is null. A grant's key holds its actor and role. [Current state](#current-state)                                                                  |

A record's address is its stream ID and record ID together, written `streams/<stream-uuid>/records/<record-uuid>` in the API, in browser links and in exports. Every reference, type pin and reservation names a record by that pair. No API or link accepts a record ID alone. Every unique key of history includes the stream ID, so history can be partitioned or distributed by stream without rewriting a cited address. [Scaling past one primary](scaling.md#1-key-history-by-stream-id)

A record's `access` reference points to an access-set record in the same stream, which lists the access references a reader must pass. An access reference names an authority by the connection's record address, together with a resource key that only the authority's provider interprets. Orchestra's own grants use the project as the authority and the run stream as the resource. The access-set record carries no access of its own, and only the core reads it. A stream appends a new access-set record only when its set changes, so many records share one. The core checks every reference in the set when it uses the record. [Evidence access](agents-and-evidence.md#evidence-access)

A reader bookmarks a committed position. Timestamps alone can miss an event stamped before another transaction but committed after it.

### Reference

| Field                                                   | Example                          | What it tells you                                                                                                                                          |
| ------------------------------------------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Reference.stream_id**, **Reference.record_id**        | `run-42`, `assessment-2`         | The source record where the arrow starts. The reference lives with its source's history.                                                                   |
| **Reference.role**                                      | `cites`                          | What the source says about the target. The assessment type declares this role.                                                                             |
| **Reference.ordinal**                                   | `0`                              | Which slot this target occupies among this assessment's `cites` links. A second citation uses slot 1. The type determines whether their order has meaning. |
| **Reference.target_stream_id**, **Reference.target_id** | `evidence-7`, `interpretation-4` | The exact record the arrow reaches, here the interpretation the assessment used. The pair finds the record without a lookup.                               |

A stream position orders records in a history. An ordinal distinguishes links on one record. Assessment 2 can occupy position 7 in run 42 and have two citations at ordinals 0 and 1.

### Reservation

| Field                     | Example          | What it tells you                                                                                                                                                                                                                      |
| ------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Reservation.stream_id** | `run-42`         | The stream within which the reservation applies, which is always the stream of the record that holds it. A run's stream is the scope for completing one of its visits. A target stream is the scope for a publication that spans runs. |
| **Reservation.namespace** | `complete-visit` | The name of the uniqueness rule. A first reminder for the same visit uses its own namespace, `first-reminder`.                                                                                                                         |
| **Reservation.value**     | `visit-5`        | The value reserved under this rule. A completion command reserves the ID of the visit it completes.                                                                                                                                    |
| **Reservation.record_id** | `command-9`      | The record in that stream that holds the reservation. A matching retry retrieves the same command.                                                                                                                                     |

A retry can supply `run-42`, `complete-visit` and `visit-5` even if it never received the command ID. That tuple retrieves `command-9`. The command can have additional identifiers. The provider's receipt establishes what happened when a command requested an external action.

## From message to decision

The following are record kinds and reference roles. A project can present them to its users as its own review process.

| Record in the example   | Local data                                                | References that carry its meaning                                                                                       |
| ----------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Source capture          | Message revision key, content digest or protected locator | Connector scope and capture type                                                                                        |
| Observation             | Message passage, source time and collection details       | Source capture, author, optionally the target snapshot or provider attempt                                              |
| Claim                   | Applicable time and any literal value                     | Exact subject snapshot, predicate revision, object snapshot when applicable                                             |
| Interpretation          | When the interpretation was made                          | Claim, observation, interpreter and stance revision                                                                     |
| Decision and assessment | Answer, criterion outcome and rationale                   | Decision refers to the expected visit, grant, target and assessments. Each assessment cites the exact evidence it used. |
| Transition              | Observed occurrence key, rule key and time                | Authorizing decision when present, consumed visits and opened visits through their causal links                         |

For a concrete citation, the reference rows can look like this. Short IDs stand for record addresses, each a stream ID with a record ID, and each role shown occupies ordinal zero.

```text
source record      role          target record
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

Causality must survive forks, joins and repeated visits. For example, record `visit.opened_by` on each new visit and `transition.consumes` on a firing transition for each consumed visit. These references can be written without changing an earlier visit. Stream position orders writes within one history. It cannot establish causality across branches or streams. A stale reply remains an observation even when the expected snapshot or grant check fails.

## Workflow runtime contract

The workflow runtime port carries wakeups and timers only. The shell asks it to wake a run at or after a time, and the runtime delivers that wakeup to the shell at least once. A timer, such as a reminder's deadline, is a wakeup set for a later time. The runtime never reads storage and keeps no copy of run state. On a wakeup, the shell loads the run's open visits from storage and the core decides the transition. The core owns authorization, citations and effect identity.

The shell appends the accepted decision, its assessments, their citations, the completion command and an outbox record for the wakeup in one transaction. After commit, the shell reads the outbox through the storage port and calls the workflow runtime port. A crash between the commit and the call makes the shell repeat the call, so a run can wake more than once. Each wakeup goes through the core again, which decides from the visits the shell loads.

A visit can be authorized while still waiting. The completion command reserves a key in the run scope for completion of that visit. A competing command for the same visit cannot commit under that key. A reader derives pending, confirmed, obsolete or unresolved status from the newest command and correlated outcome records under their state keys. [Current state](#current-state)

Before calling an external provider, the shell appends an operation record to the target's stream, and the operation record reserves its operation key there. A target stream is named `targets/<capability>/<target-key>` in the project. The capability contract declares which invoke inputs form the target key, and the core derives the stream from them. The operation key combines the capability revision, the target key and the addresses of the exact input records, so two runs that publish the same revision to the same target reach the same operation. The first append to a target stream creates it. Then the run appends its attempt to its own stream in a second commit, citing the operation. If the shell stops between the two commits, a retry reaches the same reservation and recovers the operation record. Retries write attempts referring to that operation. If the provider applied the effect but lost the reply, reconcile using its idempotency facility or receipt lookup. A reservation in Orchestra cannot guarantee that a remote provider performed an effect once. If the outcome is ambiguous, preserve that state.

## Consistency at the write boundary

The storage provider increments the stream's counter and inserts its records, outgoing references and applicable reservations in one transaction. A failed append rolls back the counter. A concurrent append to the same stream waits for the committed position. Independent streams can append concurrently.

The pilot database enforces existing targets, unique stream positions, one target per numbered role slot, and one owner per scoped key. The core enforces required role counts, target types, candidate and visit identity, actor authority and source access. A matching retry recovers the committed outcome. A conflicting request fails. [Scaling past one primary](scaling.md#3-check-constraints-across-writers) says how these rules hold as the store grows.

A trusted bootstrap record may pin its own type. Other types pin an installed type revision. A type revision defines the shape of the value and allowed reference roles. Corrections, revisions and revocations append new records. A reader finds current state, such as the current grant or the newest activation, by its state key. [Current state](#current-state) A reader's permission to view a decision is checked separately from permission to view its source. [Evidence access](agents-and-evidence.md#evidence-access)

## Current state

A record type declares whether its records set state, and which fields of its value form the state key. A grant's state key is its actor and role. A step of the durable engine uses its step key, and a record of a visit's status uses the visit. [#61](https://github.com/JimLundin/orchestra/issues/61) When the storage provider appends a record, it writes the state key into the record's `state_key` column. A writer can't choose a key the record's type doesn't declare. A record whose type sets no state has no state key. The name of the term and of its column may change with [#57](https://github.com/JimLundin/orchestra/issues/57).

The current state for a key is the stream's newest record under that key. The storage provider finds it with one lookup on the index over `(stream_id, state_key, position desc)`. Orchestra keeps no separate current-state table, so the history stays the only store and nothing needs rebuilding. A correction or revocation is an ordinary append of a newer record under the same key, so the next read after its commit sees it. The index starts with the stream ID, the distribution key of [scaling step 1](scaling.md#1-key-history-by-stream-id), so each lookup reaches one shard. A grant held in another writer's stream takes one routed read.

A reader derives pending, confirmed, obsolete and unresolved status from the newest command and outcome records under their state keys. No record stores a status.

A view across many streams, such as the review inbox or search, is a projection updated after commit. A projection may lag, and it can be rebuilt from the history. Authorization, source access and the durable engine never read a projection.

## Document store commit

The document store holds the primary sources Orchestra cites. A document stream holds a record per immutable revision. Its manifest names the exact byte version, media type, length and SHA-256 digest. An authorized reader can cite that record or a page or byte range within it. Every download, range request and search snippet uses the current source-access policy. A newer upload gets a new revision.

A document commits without a transaction shared with storage. The shell stages the object in the document store and checks its length and SHA-256 digest. Then the shell appends the revision record that cites the object. If the append fails, the object stays uncited, and the document store collects uncited objects later. It retains every cited object version. A reader reaches an object only through a revision record. The object store provider follows this protocol. It writes each object once under a key built from the project and the SHA-256 digest, so a second upload of the same bytes finds the existing object. The revision's manifest names the digest algorithm and value, length, media type, store binding and object key, and the provider's version ID when it has one. A citation names the revision record and an optional page or byte range, never a key or URL. Moving bytes between stores copies objects and changes the binding, and no cited record changes.

Each upload has a staging row in storage with its digest, start time and state. The document store collects an uncited object once it is older than the database's recovery window, so a database restored to an earlier point still finds every object it cites. The bucket's versioning with Object Lock or soft delete covers at least the same window. The shell serves every download and range read and checks current source access on each request. A presigned URL would keep working after a revocation until it expired. A target with no object store can bind a provider that keeps the bytes as ordered `bytea` chunks in PostgreSQL. [#14](https://github.com/JimLundin/orchestra/issues/14)
