import type { AppendRefused, Appended, NewRecord, RecordAddress } from "@orchestra/app/storage";
import { Effect, Layer } from "effect";
import { Postgres, postgres } from "./postgres.ts";
import { ReviewInbox, reviewInbox } from "@orchestra/app/projection";
import { Storage, storage } from "@orchestra/app/storage";
import { expect, it } from "@effect/vitest";
import type { PgClient } from "@effect/sql-pg/PgClient";
import type { SqlClient } from "effect/sql/SqlClient";
import { TestClock } from "effect/testing";
import type { Waiting } from "@orchestra/app/projection";
import { layerWebCrypto } from "effect/crypto/SecureRandom";

interface Types {
  readonly decision: RecordAddress;
  readonly visit: RecordAddress;
}

interface Behind {
  readonly decision: Appended;
  readonly elsewhere: RecordAddress;
  readonly waiting: ReadonlySet<Waiting>;
}

type Needs = Postgres | ReviewInbox | Storage;

const services = Layer.provide(Layer.provideMerge(storage, postgres), layerWebCrypto);

const timeout = 60_000;

const appendTo = (
  name: string,
  records: readonly [NewRecord, ...ReadonlyArray<NewRecord>],
): Effect.Effect<Appended, AppendRefused, Postgres | Storage> =>
  Effect.gen(function* appended() {
    const { append } = yield* Storage;
    const { project } = yield* Postgres;
    return yield* append({ records, stream: { name, project } });
  });

const defineType: Effect.Effect<RecordAddress, AppendRefused, Postgres | Storage> = Effect.gen(
  function* defined() {
    const meta = yield* appendTo("types", [{ type: "itself", value: {} }]);
    const type = yield* appendTo("types", [{ type: meta.records[0].address, value: {} }]);
    return type.records[0].address;
  },
);

const types: Effect.Effect<Types, AppendRefused, Postgres | Storage> = Effect.all({
  decision: defineType,
  visit: defineType,
});

const opened = (
  { visit }: Types,
  run: string,
): Effect.Effect<RecordAddress, AppendRefused, Postgres | Storage> =>
  Effect.gen(function* openVisit() {
    const { records } = yield* appendTo(run, [{ type: visit, value: { step: "review" } }]);
    return records[0].address;
  });

const decided = (
  { decision }: Types,
  run: string,
  visit: RecordAddress,
): Effect.Effect<Appended, AppendRefused, Postgres | Storage> =>
  appendTo(run, [{ type: decision, value: { verdict: "approve", visit } }]);

const interleaved = (defined: Types): Effect.Effect<ReadonlySet<Waiting>, AppendRefused, Needs> =>
  Effect.gen(function* appendAndCatchUp() {
    const { catchUp } = yield* ReviewInbox;
    const first = yield* opened(defined, "runs/1");
    yield* catchUp;
    const second = yield* opened(defined, "runs/2");
    yield* decided(defined, "runs/1", first);
    yield* catchUp;
    const third = yield* opened(defined, "runs/1");
    yield* catchUp;
    return new Set([{ visit: second }, { visit: third }]);
  });

const rebuildsLiveInbox = (defined: Types): Effect.Effect<void, AppendRefused, Needs> =>
  Effect.gen(function* rebuildAfterLive() {
    const { rebuild, waiting } = yield* ReviewInbox;
    const expected = yield* interleaved(defined);
    const live = yield* waiting;
    yield* rebuild;
    expect(yield* waiting).toStrictEqual(live);
    expect(new Set(live)).toStrictEqual(expected);
  });

const fallBehind = (defined: Types): Effect.Effect<Behind, AppendRefused, Needs> =>
  Effect.gen(function* appendWithoutCatchingUp() {
    const { applied, catchUp, waiting } = yield* ReviewInbox;
    const first = yield* opened(defined, "runs/1");
    yield* catchUp;
    const before = yield* applied;
    const second = yield* opened(defined, "runs/1");
    const decision = yield* decided(defined, "runs/1", first);
    const third = yield* opened(defined, "runs/2");
    expect(yield* waiting).toStrictEqual([{ visit: first }]);
    expect(yield* applied).toStrictEqual(before);
    return { decision, elsewhere: third, waiting: new Set([{ visit: second }, { visit: third }]) };
  });

const catchesUp = (defined: Types): Effect.Effect<void, AppendRefused, Needs> =>
  Effect.gen(function* catchUpAfterLag() {
    const { applied, catchUp, waiting } = yield* ReviewInbox;
    const behind = yield* fallBehind(defined);
    yield* catchUp;
    const runs = new Set([behind.decision.stream, behind.elsewhere.stream]);
    const after = yield* applied;
    expect(new Set(yield* waiting)).toStrictEqual(behind.waiting);
    expect(new Set(after.filter(({ stream }) => runs.has(stream)))).toStrictEqual(
      new Set([
        { position: behind.decision.records[0].position, stream: behind.decision.stream },
        { position: 1, stream: behind.elsewhere.stream },
      ]),
    );
  });

const withInbox = (
  test: typeof catchesUp,
): Effect.Effect<void, AppendRefused, PgClient | Postgres | SqlClient | Storage> =>
  Effect.gen(function* provideInbox() {
    const defined = yield* types;
    yield* test(defined).pipe(Effect.provide(reviewInbox(defined)));
  });

it.effect(
  "rebuilds a review inbox equal to the live inbox after the same appends",
  () => withInbox(rebuildsLiveInbox).pipe(Effect.provide(services), TestClock.withLive),
  timeout,
);

it.effect(
  "catches up a lagging review inbox from its recorded positions",
  () => withInbox(catchesUp).pipe(Effect.provide(services), TestClock.withLive),
  timeout,
);
