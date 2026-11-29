import type { AppendRefused, Appended, NewRecord, RecordAddress } from "@orchestra/app/storage";
import { Effect, Layer } from "effect";
import type { PgClient } from "@effect/sql-pg/PgClient";
import type { SqlClient } from "effect/sql/SqlClient";
import { ReviewInbox, reviewInbox } from "@orchestra/app/projection";
import { Storage, storage } from "@orchestra/app/storage";
import { Postgres, postgres } from "./postgres.ts";
import { describe, expect, layer } from "@effect/vitest";
import { layerWebCrypto } from "effect/crypto/SecureRandom";

interface Types {
  readonly decision: RecordAddress;
  readonly visit: RecordAddress;
}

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
  Effect.map(
    appendTo(run, [{ type: visit, value: { step: "review" } }]),
    ({ records }) => records[0].address,
  );

const decided = (
  { decision }: Types,
  run: string,
  visit: RecordAddress,
): Effect.Effect<Appended, AppendRefused, Postgres | Storage> =>
  appendTo(run, [{ type: decision, value: { verdict: "approve", visit } }]);

const withInbox = <A, E>(
  body: (defined: Types) => Effect.Effect<A, E, Postgres | ReviewInbox | Storage>,
): Effect.Effect<A, AppendRefused | E, PgClient | Postgres | SqlClient | Storage> =>
  Effect.gen(function* provideInbox() {
    const defined = yield* types;
    return yield* body(defined).pipe(Effect.provide(reviewInbox(defined)));
  });

const services = Layer.provide(Layer.provideMerge(storage, postgres), layerWebCrypto);

describe("rebuilding the review inbox", () => {
  layer(services, { excludeTestServices: true, timeout: "60 seconds" })((it) => {
    it.effect("rebuilds an inbox equal to the live inbox after the same appends", () =>
      withInbox((defined) =>
        Effect.gen(function* rebuildsLiveInbox() {
        const { catchUp, rebuild, waiting } = yield* ReviewInbox;
        const first = yield* opened(defined, "runs/1");
        yield* catchUp;
        const second = yield* opened(defined, "runs/2");
        yield* decided(defined, "runs/1", first);
        yield* catchUp;
        const third = yield* opened(defined, "runs/1");
        yield* catchUp;
        const live = yield* waiting;
        yield* rebuild;
        expect(yield* waiting).toStrictEqual(live);
        expect(new Set(live)).toStrictEqual(new Set([{ visit: second }, { visit: third }]));
        }),
      ),
    );
  });
});

describe("catching up a lagging review inbox", () => {
  layer(services, { excludeTestServices: true, timeout: "60 seconds" })((it) => {
    it.effect("catches up from its recorded positions after falling behind", () =>
      withInbox((defined) =>
        Effect.gen(function* catchesUp() {
          const { applied, catchUp, waiting } = yield* ReviewInbox;
          const first = yield* opened(defined, "runs/1");
          yield* catchUp;
          const before = yield* applied;
          const second = yield* opened(defined, "runs/1");
          const decision = yield* decided(defined, "runs/1", first);
          const third = yield* opened(defined, "runs/2");
          expect(yield* waiting).toStrictEqual([{ visit: first }]);
          expect(yield* applied).toStrictEqual(before);
          yield* catchUp;
          const runs = new Set([first.stream, third.stream]);
          const after = yield* applied;
          expect(new Set(yield* waiting)).toStrictEqual(
            new Set([{ visit: second }, { visit: third }]),
          );
          expect(new Set(after.filter(({ stream }) => runs.has(stream)))).toStrictEqual(
            new Set([
              { position: decision.records[0].position, stream: first.stream },
              { position: 1, stream: third.stream },
            ]),
          );
        }),
      ),
    );
  });
});
