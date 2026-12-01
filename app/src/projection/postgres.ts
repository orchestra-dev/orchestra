import { Applied, ReviewInbox } from "./inbox.ts";
import { Array as Arr, Context, Effect, Layer, Option, Schema } from "effect";
import type { InboxDefinition, Waiting } from "./inbox.ts";
import { RecordAddress, Storage } from "@orchestra/app/storage";
import { and, asc, eq, gt, isNull, or } from "drizzle-orm";
import { reviewInbox as inbox, projection, projectionPosition } from "./tables.ts";
import type { PgClient } from "@effect/sql-pg/PgClient";
import { SqlClient } from "effect/sql/SqlClient";
import type { StoredRecord } from "@orchestra/app/storage";
import { makeWithDefaults } from "drizzle-orm/effect-postgres";
import { stream } from "@orchestra/app/storage/tables";

class Database extends Context.Service<
  Database,
  Effect.Success<ReturnType<typeof makeWithDefaults>>
>()("orchestra/projection/Database") {}

type Needs = Database | SqlClient | Storage;

type Applying = Pick<StoredRecord, "address" | "position" | "type" | "value">;

const name = "review-inbox";

const beforeFirstRecord = 0;

const Moved = Schema.Array(Schema.Struct({ stream: Schema.String }));

const AppliedRows = Schema.Array(Applied);

const WaitingRows = Schema.Array(RecordAddress);

const Decision = Schema.Struct({ visit: RecordAddress });

const sameAddress = (left: RecordAddress, right: RecordAddress): boolean =>
  left.id === right.id && left.stream === right.stream;

const lock: Effect.Effect<void, never, Database> = Effect.gen(function* lockProjection() {
  const db = yield* Database;
  yield* db.insert(projection).values({ name }).onConflictDoNothing();
  yield* db.select().from(projection).where(eq(projection.name, name)).for("update");
}).pipe(Effect.orDie);

const appliedIn = (id: string): Effect.Effect<number, never, Database> =>
  Effect.gen(function* readApplied() {
    const db = yield* Database;
    const rows = yield* db
      .select({ position: projectionPosition.position, stream: projectionPosition.streamId })
      .from(projectionPosition)
      .where(and(eq(projectionPosition.projection, name), eq(projectionPosition.streamId, id)));
    const found = yield* Schema.decodeUnknownEffect(AppliedRows)(rows);
    return Option.match(Arr.head(found), {
      onNone: () => beforeFirstRecord,
      onSome: ({ position }) => position,
    });
  }).pipe(Effect.orDie);

const settled = (written: Applying): Option.Option<RecordAddress> =>
  Option.filter(
    Option.map(Schema.decodeUnknownOption(Decision)(written.value), ({ visit }) => visit),
    (visit) => visit.stream === written.address.stream,
  );

const applyRecord = (
  definition: InboxDefinition,
  written: Applying,
): Effect.Effect<void, never, Database> =>
  Effect.gen(function* apply() {
    const db = yield* Database;
    if (sameAddress(written.type, definition.visit)) {
      yield* db
        .insert(inbox)
        .values({
          position: written.position,
          visitId: written.address.id,
          visitStreamId: written.address.stream,
        })
        .onConflictDoNothing();
    }
    const visit = sameAddress(written.type, definition.decision) ? settled(written) : Option.none();
    if (Option.isSome(visit)) {
      yield* db
        .delete(inbox)
        .where(and(eq(inbox.visitStreamId, visit.value.stream), eq(inbox.visitId, visit.value.id)));
    }
  }).pipe(Effect.orDie);

const record = (id: string, position: number): Effect.Effect<void, never, Database> =>
  Effect.gen(function* recordPosition() {
    const db = yield* Database;
    yield* db
      .insert(projectionPosition)
      .values({ position, projection: name, streamId: id })
      .onConflictDoUpdate({
        set: { position },
        target: [projectionPosition.projection, projectionPosition.streamId],
      });
  }).pipe(Effect.orDie);

const applyStream = (definition: InboxDefinition, id: string): Effect.Effect<void, never, Needs> =>
  Effect.gen(function* applyNewRecords() {
    const sql = yield* SqlClient;
    const { read } = yield* Storage;
    const apply = Effect.gen(function* applyLocked() {
      yield* lock;
      const records = yield* read({ after: yield* appliedIn(id), stream: id });
      for (const written of records) {
        yield* applyRecord(definition, written);
      }
      if (Arr.isReadonlyArrayNonEmpty(records)) {
        yield* record(id, Arr.lastNonEmpty(records).position);
      }
    });
    yield* sql.withTransaction(apply).pipe(Effect.catchTag("SqlError", Effect.die));
  });

const moved: Effect.Effect<ReadonlyArray<string>, never, Database> = Effect.gen(
  function* movedStreams() {
    const db = yield* Database;
    const rows = yield* db
      .select({ stream: stream.id })
      .from(stream)
      .leftJoin(
        projectionPosition,
        and(eq(projectionPosition.streamId, stream.id), eq(projectionPosition.projection, name)),
      )
      .where(
        or(
          isNull(projectionPosition.position),
          gt(stream.lastPosition, projectionPosition.position),
        ),
      )
      .orderBy(asc(stream.id));
    const found = yield* Schema.decodeUnknownEffect(Moved)(rows);
    return found.map((row) => row.stream);
  },
).pipe(Effect.orDie);

const catchUp = (definition: InboxDefinition): Effect.Effect<void, never, Needs> =>
  Effect.gen(function* applyMoved() {
    const streams = yield* moved;
    yield* Effect.forEach(streams, (id) => applyStream(definition, id), { discard: true });
  });

const rebuild = (definition: InboxDefinition): Effect.Effect<void, never, Needs> =>
  Effect.gen(function* replayHistory() {
    const db = yield* Database;
    const sql = yield* SqlClient;
    const replay = Effect.gen(function* replayLocked() {
      yield* lock;
      yield* db.delete(inbox).pipe(Effect.orDie);
      yield* db
        .delete(projectionPosition)
        .where(eq(projectionPosition.projection, name))
        .pipe(Effect.orDie);
      yield* catchUp(definition);
    });
    yield* sql.withTransaction(replay).pipe(Effect.catchTag("SqlError", Effect.die));
  });

const applied: Effect.Effect<ReadonlyArray<Applied>, never, Database> = Effect.gen(
  function* readPositions() {
    const db = yield* Database;
    const rows = yield* db
      .select({ position: projectionPosition.position, stream: projectionPosition.streamId })
      .from(projectionPosition)
      .where(eq(projectionPosition.projection, name))
      .orderBy(asc(projectionPosition.streamId));
    return yield* Schema.decodeUnknownEffect(AppliedRows)(rows);
  },
).pipe(Effect.orDie);

const waiting: Effect.Effect<ReadonlyArray<Waiting>, never, Database> = Effect.gen(
  function* readWaiting() {
    const db = yield* Database;
    const rows = yield* db
      .select({ id: inbox.visitId, stream: inbox.visitStreamId })
      .from(inbox)
      .orderBy(asc(inbox.visitStreamId), asc(inbox.position));
    const visits = yield* Schema.decodeUnknownEffect(WaitingRows)(rows);
    return visits.map((visit) => ({ visit }));
  },
).pipe(Effect.orDie);

const database = Layer.effect(Database, makeWithDefaults());

const reviewInbox = (
  definition: InboxDefinition,
): Layer.Layer<ReviewInbox, never, PgClient | SqlClient | Storage> =>
  Layer.effect(
    ReviewInbox,
    Effect.gen(function* services() {
      const context = yield* Effect.context<Needs>();
      const provided = Effect.provideContext(context);
      return ReviewInbox.of({
        applied: provided(applied),
        catchUp: provided(catchUp(definition)),
        rebuild: provided(rebuild(definition)),
        waiting: provided(waiting),
      });
    }),
  ).pipe(Layer.provide(database));

export { reviewInbox };
