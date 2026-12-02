import type {
  AppendRefused,
  AppendRequest,
  Appended,
  NewRecord,
  NewestRequest,
  ReadRequest,
  RecordAddress,
  StateDeclaration,
  StateKey,
} from "./port.ts";
import { Array as Arr, Clock, Context, DateTime, Effect, Layer, Option, Schema } from "effect";
import {
  MissingStateKeyField,
  RecordTypeDeclaration,
  Storage,
  StoredRecord,
  UndeclaredStateKey,
  UnknownRecordType,
} from "./port.ts";
import { and, asc, desc, eq, gt } from "drizzle-orm";
import { record, stream } from "./tables.ts";
import type { PgClient } from "@effect/sql-pg/PgClient";
import { SecureRandom } from "effect/crypto/SecureRandom";
import { SqlClient } from "effect/sql/SqlClient";
import { makeWithDefaults } from "drizzle-orm/effect-postgres";

class Database extends Context.Service<
  Database,
  Effect.Success<ReturnType<typeof makeWithDefaults>>
>()("orchestra/storage/Database") {}

const next = 1;

const storedColumns = {
  address: { id: record.id, stream: record.streamId },
  position: record.position,
  recordedAt: record.recordedAt,
  type: { id: record.typeId, stream: record.typeStreamId },
  value: record.value,
} as const;

const LockedStream = Schema.Struct({ id: Schema.String, lastPosition: Schema.Int });

type LockedStream = typeof LockedStream.Type;

const LockedRows = Schema.Tuple([LockedStream]);

const TypeRow = Schema.Tuple([Schema.Struct({ value: RecordTypeDeclaration })]);

const StoredRecords = Schema.Array(StoredRecord);

const encodeKey = ({ fields, namespace }: StateKey): string =>
  JSON.stringify([
    namespace,
    Object.keys(fields)
      .toSorted()
      .map((field) => [field, fields[field]]),
  ]);

const declaredKey = (
  state: StateDeclaration | undefined,
  value: unknown,
): Effect.Effect<Option.Option<StateKey>, MissingStateKeyField> => {
  if (state === undefined) {
    return Effect.succeedNone;
  }
  const fields = Schema.Struct(
    Object.fromEntries(state.fields.map((field) => [field, Schema.String])),
  );
  return Schema.decodeUnknownEffect(fields)(value).pipe(
    Effect.map((values) => Option.some({ fields: values, namespace: state.namespace })),
    Effect.mapError(() => MissingStateKeyField.make({ declaration: state })),
  );
};

const stateKeyOf = (
  declaration: RecordTypeDeclaration,
  written: NewRecord,
): Effect.Effect<string | null, AppendRefused> =>
  Effect.gen(function* decideStateKey() {
    const declared = yield* declaredKey(declaration.state, written.value);
    const encoded = Option.map(declared, encodeKey);
    if (written.stateKey !== undefined && !Option.contains(encoded, encodeKey(written.stateKey))) {
      return yield* Effect.fail(UndeclaredStateKey.make({ declared, stated: written.stateKey }));
    }
    return Option.getOrNull(encoded);
  });

const typeRows = (type: RecordAddress): Effect.Effect<unknown, never, Database> =>
  Effect.gen(function* selectTypeRows() {
    const db = yield* Database;
    return yield* db
      .select({ value: record.value })
      .from(record)
      .where(and(eq(record.streamId, type.stream), eq(record.id, type.id)))
      .pipe(Effect.orDie);
  });

const declarationOf = (
  self: RecordAddress,
  written: NewRecord,
): Effect.Effect<readonly [RecordAddress, RecordTypeDeclaration], UnknownRecordType, Database> =>
  Effect.gen(function* resolveDeclaration() {
    const pinned = written.type === "itself" ? self : written.type;
    const rows = written.type === "itself" ? [{ value: written.value }] : yield* typeRows(pinned);
    const decoded = Schema.decodeUnknownOption(TypeRow, { onExcessProperty: "error" })(rows);
    if (Option.isNone(decoded)) {
      return yield* Effect.fail(UnknownRecordType.make({ type: pinned }));
    }
    const [{ value: declaration }] = decoded.value;
    return [pinned, declaration] as const;
  });

const lockStream = ({
  name,
  project,
}: AppendRequest["stream"]): Effect.Effect<LockedStream, never, Database | SecureRandom> =>
  Effect.gen(function* lockOrCreate() {
    const db = yield* Database;
    const random = yield* SecureRandom;
    const id = yield* random.uuidV7();
    yield* db.insert(stream).values({ id, name, projectId: project }).onConflictDoNothing();
    const rows = yield* db
      .select({ id: stream.id, lastPosition: stream.lastPosition })
      .from(stream)
      .where(and(eq(stream.projectId, project), eq(stream.name, name)))
      .for("update");
    const [locked] = yield* Schema.decodeUnknownEffect(LockedRows)(rows);
    return locked;
  }).pipe(Effect.orDie);

interface Batch {
  readonly locked: LockedStream;
  readonly recordedAt: number;
}

const recordRow = (
  { locked, recordedAt }: Batch,
  written: NewRecord,
  index: number,
): Effect.Effect<typeof record.$inferInsert, AppendRefused, Database | SecureRandom> =>
  Effect.gen(function* buildRow() {
    const random = yield* SecureRandom;
    const id = yield* random.uuidV7();
    const [type, declaration] = yield* declarationOf({ id, stream: locked.id }, written);
    return {
      id,
      position: locked.lastPosition + index + next,
      recordedAt: DateTime.toDateUtc(DateTime.makeUnsafe(recordedAt)),
      stateKey: yield* stateKeyOf(declaration, written),
      streamId: locked.id,
      typeId: type.id,
      typeStreamId: type.stream,
      value: written.value,
    };
  });

const newest = ({
  key,
  stream: id,
}: NewestRequest): Effect.Effect<Option.Option<StoredRecord>, never, Database> =>
  Effect.gen(function* findNewest() {
    const db = yield* Database;
    const stateKey = encodeKey(key);
    const rows = yield* db
      .select(storedColumns)
      .from(record)
      .where(and(eq(record.streamId, id), eq(record.stateKey, stateKey)))
      .orderBy(desc(record.position))
      .limit(next);
    const found = yield* Schema.decodeUnknownEffect(StoredRecords)(rows);
    return Arr.head(found);
  }).pipe(Effect.orDie);

const get = ({
  id,
  stream: streamId,
}: RecordAddress): Effect.Effect<Option.Option<StoredRecord>, never, Database> =>
  Effect.gen(function* findRecord() {
    const db = yield* Database;
    const rows = yield* db
      .select(storedColumns)
      .from(record)
      .where(and(eq(record.streamId, streamId), eq(record.id, id)));
    const found = yield* Schema.decodeUnknownEffect(StoredRecords)(rows);
    return Arr.head(found);
  }).pipe(Effect.orDie);

const read = ({
  after,
  stream: id,
}: ReadRequest): Effect.Effect<ReadonlyArray<StoredRecord>, never, Database> =>
  Effect.gen(function* readAfter() {
    const db = yield* Database;
    const rows = yield* db
      .select(storedColumns)
      .from(record)
      .where(and(eq(record.streamId, id), gt(record.position, after)))
      .orderBy(asc(record.position));
    return yield* Schema.decodeUnknownEffect(StoredRecords)(rows);
  }).pipe(Effect.orDie);

const appendBatch = (
  request: AppendRequest,
): Effect.Effect<Appended, AppendRefused, Database | SecureRandom> =>
  Effect.gen(function* insertBatch() {
    const db = yield* Database;
    const locked = yield* lockStream(request.stream);
    const batch = { locked, recordedAt: yield* Clock.currentTimeMillis };
    const rows = yield* Effect.forEach(request.records, (written, index) =>
      recordRow(batch, written, index),
    );
    yield* db.insert(record).values(rows).pipe(Effect.orDie);
    yield* db
      .update(stream)
      .set({ lastPosition: locked.lastPosition + rows.length })
      .where(eq(stream.id, locked.id))
      .pipe(Effect.orDie);
    const records = yield* read({ after: locked.lastPosition, stream: locked.id });
    if (!Arr.isReadonlyArrayNonEmpty(records)) {
      return yield* Effect.die("an append read back no record");
    }
    return { records, stream: locked.id };
  });

const append = (
  request: AppendRequest,
): Effect.Effect<Appended, AppendRefused, Database | SecureRandom | SqlClient> =>
  Effect.gen(function* appendInTransaction() {
    const sql = yield* SqlClient;
    return yield* sql
      .withTransaction(appendBatch(request))
      .pipe(Effect.catchTag("SqlError", Effect.die));
  });

const database = Layer.effect(Database, makeWithDefaults());

const storage: Layer.Layer<Storage, never, PgClient | SecureRandom | SqlClient> = Layer.effect(
  Storage,
  Effect.gen(function* services() {
    const context = yield* Effect.context<Database | SecureRandom | SqlClient>();
    const provided = Effect.provideContext(context);
    return Storage.of({
      append: (request) => provided(append(request)),
      get: (address) => provided(get(address)),
      newest: (request) => provided(newest(request)),
      read: (request) => provided(read(request)),
    });
  }),
).pipe(Layer.provide(database));

export { storage };
