# Records, references and write rules

Orchestra stores workflow definitions, execution history and evidence in one typed graph. A stream is one history. A record is one immutable revision or occurrence in a stream. A reference links a record to an exact target record under a named relation. A record's type is itself a record, so a deployment defines its types at runtime, and the ontology lives in the same graph as the facts it describes. [Logical schema](model.dbml)

```mermaid
erDiagram
    Stream ||--o{ Record : "holds, in position order"
    Record ||--o{ Reference : "has outgoing"
    Reference }o--|| Record : "targets an exact"
    Record }o--|| Record : "pins its type revision"
    Record }o--|| Record : "is recorded by an actor"
    Record }o--o| Record : "is readable under an access set"
    Stream ||--o| Lease : "is claimed by a worker"
    Record ||--o| Outbox : "has follow-up work"
```

## The tables

| Table | What it holds |
| --- | --- |
| `Stream` | A stable ID and an append counter. Everything else about a stream, its project included, is a record. |
| `Record` | One assertion, revision or occurrence, at a unique position in its stream. It pins an exact type revision, names the actor that recorded it and the access set a reader must pass, and holds a typed value. |
| `Reference` | One target of one relation on a source record. Source, relation and ordinal are its primary key, and the ordinal orders a relation's targets. |
| `Lease` | One worker's claim on a run stream while it works. |
| `Outbox` | Work due after a commit, such as a provider call or a timer. |

Stream, Record and Reference are the history. Lease and Outbox serve the durable runtime and are not history. [Workflow runtime contract](#workflow-runtime-contract)

Database columns are snake_case, such as `stream_id`. Value fields and relation keys are camelCase, such as `openedBy`. Code names a record `NewRecord` before an append and `StoredRecord` after it, which avoids TypeScript's `Record` type.

## Record address

A record's address is its stream ID and record ID together, written `streams/<stream-uuid>/records/<record-uuid>` in the API, the SDK, browser links and exports. No API or link accepts a record ID alone, because routing needs the stream once history is sharded. Every table carries the stream in its keys, so an address that names the wrong stream finds no record. [Scaling past one primary](scaling.md#1-key-history-by-stream-id)

```ts
const StreamId = Schema.UUID.pipe(Schema.brand("StreamId"));
const RecordId = Schema.UUID.pipe(Schema.brand("RecordId"));
const RecordAddress = Schema.Struct({ stream: StreamId, id: RecordId });
```

Storage mints record IDs as UUIDv7. A reader bookmarks a committed position, since a timestamp can miss a record stamped before another transaction but committed after it.

## Types

Types are defined at runtime as records. Orchestra's ontology is a graph of typed records and relations, not a set of tables, so adding a type or a relation adds records and changes no schema.

**One rule for anything with revisions.** A type, a property, a capability, a workflow and an actor each have a stream, and the stream is its identity. Each record in it after the stream record and access set is a revision. A reference always targets an exact revision. Where a rule means the thing rather than the version, the core compares streams: a relation rule that targets a revision of the decision type admits a record pinned to any revision of decision or of its subtypes.

**Type revisions.** A type revision's value holds:

- `definition`, in prose.
- `value`, the JSON Schema of its records' values. Every object is closed with `additionalProperties: false`, and the schema uses only the keywords of the [schema profile](examples/workflow-authoring/schema-profile-v1.json), so the core translates it to Effect Schema and back without change.
- `relations`, a relation rule for each relation its records may use.
- `state`, when its records set state. [State keys](#state-keys-and-current-state)

The type type's first revision pins itself, so the core reads every type, the type of types included, through one mechanism.

**Properties.** A property defines what a relation means, such as `cites` or `consumes`. A relation rule names the property its relation stands for, and an interpretation names a property as its predicate, so references and claims share one vocabulary.

**Relation rules.** A relation rule gives the property, the target types, the minimum and maximum number of targets, the names of any checks, and a message. A rule without target types admits a target of any type, such as a decision's subject. A record may use only the relations its type revision declares. A key that ends in `.*` declares a relation family: its rule applies to every relation whose key starts with the text before the asterisk, such as a workflow's `uses.publish`. The property and target types resolve through the type revision's own reference rows.

**Subtypes.** A type revision may name one parent type revision through its `parent` relation. A subtype inherits its parent's value schema and relation rules, may add fields and relations, and may only tighten what it inherits. A rule that targets a type admits its subtypes. The core checks a record against its own type with every object closed, and decodes it as an ancestor by dropping the fields the ancestor doesn't declare, so every rule on the parent applies to a subtype's records.

**Checks.** A check is a named rule that reads current state, which a relation rule can name. The core implements three: `live-visit`, `expected-subject` and `current-grant`. A check is code, not a record.

**Publication.** Only the system project, which the bootstrap creates, publishes types and properties. Publication checks that parent links form a tree, that every parent and target names a type revision, that every relation rule names a property, and that a subtype only tightens what it inherits. The core types are fixtures, one file per stream. [Vocabulary schema](examples/vocabulary/vocabulary-v1.schema.json) · [Types](examples/vocabulary/types) · [Properties](examples/vocabulary/properties)

**Refusal reports.** When the core refuses a command, it returns a refusal report naming the type revision, the relation or value path, the offending target address, the relation rule or check, and the rule's message. An agent receives it as its tool result and can repair its submission.

The decision type revision shows the shape. Its reference rows map each `.property` key to a property revision and each target key to a type revision.

```json
{
  "definition": "An answer to a visit's question, made under a grant and citing its evidence.",
  "value": {
    "type": "object",
    "properties": {
      "answer": { "type": "string", "minLength": 1 },
      "rationale": { "type": "string", "minLength": 1 }
    },
    "required": ["answer", "rationale"],
    "additionalProperties": false
  },
  "relations": {
    "visit": { "property": "visit.property", "targets": ["visit.target"], "min": 1, "max": 1,
               "checks": ["live-visit"], "message": "A decision answers exactly one open visit." },
    "subject": { "property": "subject.property", "min": 1, "max": 1,
                 "checks": ["expected-subject"], "message": "A decision is about the subject its visit expects." },
    "grant": { "property": "grant.property", "targets": ["grant.target"], "min": 1, "max": 1,
               "checks": ["current-grant"], "message": "A decision is made under exactly one current grant." },
    "cites": { "property": "cites.property", "targets": ["cites.interpretation", "cites.observation"], "min": 1, "max": null,
               "message": "A decision cites at least one piece of evidence." }
  }
}
```

## State keys and current state

A type whose records set state declares a state key: a namespace, and the value fields and single-slot relations that form the key. For a relation, the key uses the target's record ID, so a record stores that ID once, as a reference. A namespace alone gives a stream one current value, such as a project's configuration.

```ts
const StateDeclaration = Schema.Struct({
  namespace: Schema.NonEmptyString,
  fields: Schema.optionalKey(Schema.NonEmptyArray(Schema.NonEmptyString)),
  relations: Schema.optionalKey(Schema.NonEmptyArray(Schema.NonEmptyString)),
});
```

When storage appends a record, it writes the state key into `state_key` from the type's declaration, so a writer can't choose a key the type doesn't declare. Publication refuses a declaration that names a relation whose rule doesn't have `min: 1` and `max: 1`.

| Type | Namespace | Key fields | Key relations | Current state it gives |
| --- | --- | --- | --- | --- |
| project | `project` | none | none | The project's name |
| configuration | `configuration` | none | none | The workflows and bindings new runs use |
| grant | `grant` | `role` | `actor` | Whether an actor holds a role |
| observation | `observation` | `sourceRevision` | none | Whether a source revision was already captured |
| operation | `operation` | `key` | none | Whether a run already requested an effect |
| step | `step` | `key` | none | A durable step's stored result |

The current state for a key is the stream's newest record under it. Storage finds it with one lookup on the index over `(stream_id, state_key, position desc)`. Orchestra keeps no current-state table, so the history is the only store. A correction or revocation is an ordinary append of a newer record under the same key, and the next read after its commit sees it.

A visit is open until a transition consumes it. The core reads that from the Reference index over `(target_stream_id, target_id, relation)` for a `consumes` reference to the visit. A run's status and a visit's status are derived on read, and no record stores a status.

A view across many streams, such as the review inbox, is a projection updated after commit. It may lag and can be rebuilt from the history. Authorization, source access and the durable runtime never read a projection.

## Projects, streams and access

**Projects.** A project is a stream whose first record is a project record with the value `{name}`. A rename appends a newer project record, and the newest one gives the name. Grants, the configuration and the project's definitions live in the project's stream.

**Streams.** Every other stream opens with a stream record at position 1, with the value `{}` and a `project` relation to its project's first record. Streams have no names. A run, a workflow or a type is reached through the references that name it.

**Access.** Every record except an access set names an access set in its own stream through `access_id`. An access set lists the access references a reader must all pass, each an authority and a resource key that only the authority's provider interprets. Orchestra's own grants use the project as the authority and the run stream as the resource. A stream appends a new access set only when its set changes, so many records share one. [Evidence access](agents-and-evidence.md#evidence-access)

**Recorder.** Every record names the actor that recorded it through `recorded_by`. The shell stamps it from the authenticated caller, so it records who put the record in the log whatever its value says.

**The bootstrap.** One transaction creates the system project: the system project record and its access set, a system actor, the type type with its self-pinning revision, and the types those records pin. Every record it appends is recorded by the system actor. The other core types and properties follow in later appends.

## From message to decision

Evidence is three types. An **observation** is a captured source passage. An **interpretation** reads an observation as supporting or contesting a claim about a subject. A **decision** answers a visit and cites the evidence it relied on.

| Record | Value | Relations |
| --- | --- | --- |
| Observation | Passage, source time, source revision and locator | `source` authority, optional `author` actor, optional `attempt` that produced it |
| Interpretation | Stance, `supports` or `contests` | `observation`, `subject`, `predicate` property, optional `object` |
| Decision | Answer and rationale | `visit`, `subject`, `grant`, `cites` interpretations or observations |
| Transition | Rule key | `consumes` visits, optional `decision` |

These are the reference rows behind the walkthrough's citation. Short IDs stand for record IDs.

```text
source record      relation      target record
decision-8         visit         visit-5
decision-8         subject       spec-B
decision-8         cites         interpretation-4
interpretation-4   observation   observation-9
interpretation-4   subject       spec-B
interpretation-4   predicate     owner-approved
observation-9      source        teams-connection
visit-5            expected      spec-B
transition-10      decision      decision-8
transition-10      consumes      visit-5
visit-11           openedBy      transition-10
```

The interpretation and the visit both point at `spec-B`, so the core compares the exact record a claim is about with the exact record the visit expects. An approval of A can't close a visit that expects B.

Causality survives forks, joins and repeated visits through references: each visit names the record that opened it, and each transition names the visits it consumed. Stream position orders writes within one history only.

## Appending

An append names the stream, the position its caller read, and the new records with their references. Storage increments the counter and inserts the records and references in one transaction. It refuses the append when the stream has moved past the position the caller read, and the caller reloads and decides again. The core therefore decides every command against the exact state it read, and two commands that race on one stream can't both commit.

The database enforces unique positions, one target per relation slot, and that a reference's source and a record's access set are in its own stream. Every foreign key to Record is `DEFERRABLE INITIALLY DEFERRED`, so the records of one append may reference each other in any order. The core enforces that a reference's target, a record's type and its recorder exist, which the database can't once they can sit on another shard. Records are never deleted, so a target that existed at append still exists. The core also enforces each record's value schema, relation rules and checks, the actor's grant and source access.

A retry needs no separate idempotency table. The core decides it against current state: a decision whose visit a transition already consumed is refused and returns that transition, an observation of a source revision already captured returns the earlier observation, and an operation already requested returns its record.

## Workflow runtime contract

The durable runtime is part of Orchestra and runs on the run's own stream. One engine drives a run. It interprets the run's pinned workflow revision and runs its agent sessions, and everything it must not repeat after a crash is a step record. A step record holds one model call, tool call, timer or awaited signal, under the state key of its step key. A resumed run reads each step's newest record by key and runs only the steps with none. The engine keeps no state outside the records and never decides who may act. [#61](https://github.com/JimLundin/orchestra/issues/61)

**Decisions advance the run in one commit.** When the core accepts a decision, it also evaluates the rule it satisfies. The shell appends the decision, the transition that consumes the visit and the visits the transition opens in one append, so a run never shows an approval that hasn't moved it. A step whose work happens outside the database, such as an `invoke` of a provider or a timer, gets an outbox row in the same append.

**Workers.** A worker takes the lease on a run that has due outbox work, or whose lease expired. Every append the worker makes still names the position it read, so a worker that lost its lease can't overwrite another's work.

**External effects.** Before calling a provider, the engine appends an operation record whose state key is the operation key: the capability revision and the addresses of the exact input records. After the call it appends an attempt with the outcome and receipt. A retry finds the operation by its key and reconciles through the provider's idempotency facility or receipt lookup. If the provider's outcome is unknown, the attempt records it as unresolved. Orchestra can't guarantee that a remote provider acted once.

## Documents

A document is cited through an observation whose locator names the exact byte version and its SHA-256 digest. The protocol that stages bytes in the object store and commits their revision record is designed when the first document capability needs it. [#14](https://github.com/JimLundin/orchestra/issues/14)
