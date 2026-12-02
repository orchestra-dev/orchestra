import type {
  AppendRefused,
  Appended,
  NewRecord,
  RecordAddress,
  StateKey,
} from "@orchestra/app/storage";
import { Effect, Layer, Option } from "effect";
import {
  MissingStateKeyField,
  Storage,
  UndeclaredStateKey,
  UnknownRecordType,
  storage,
} from "@orchestra/app/storage";
import { Postgres, postgres } from "./postgres.ts";
import { describe, expect, layer } from "@effect/vitest";
import { layerWebCrypto } from "effect/crypto/SecureRandom";

type Records = readonly [NewRecord, ...ReadonlyArray<NewRecord>];

interface Declaration {
  readonly state?: typeof grantState;
}

interface Types {
  readonly grant: RecordAddress;
  readonly note: RecordAddress;
  readonly revocation: RecordAddress;
}

const grantState = { fields: ["actor", "role"], namespace: "grant" } as const;

const held = (actor: string, role: string): StateKey => ({
  fields: { actor, role },
  namespace: grantState.namespace,
});

const appendTo = (
  name: string,
  records: Records,
): Effect.Effect<Appended, AppendRefused, Postgres | Storage> =>
  Effect.gen(function* appended() {
    const { append } = yield* Storage;
    const { project } = yield* Postgres;
    return yield* append({ records, stream: { name, project } });
  });

const refusal = (
  name: string,
  records: Records,
): Effect.Effect<AppendRefused, Appended, Postgres | Storage> =>
  Effect.flip(appendTo(name, records));

const defineType = (
  declaration: Declaration,
): Effect.Effect<RecordAddress, AppendRefused, Postgres | Storage> =>
  Effect.gen(function* defined() {
    const meta = yield* appendTo("types", [{ type: "itself", value: {} }]);
    const type = yield* appendTo("types", [{ type: meta.records[0].address, value: declaration }]);
    return type.records[0].address;
  });

const types: Effect.Effect<Types, AppendRefused, Postgres | Storage> = Effect.all({
  grant: defineType({ state: grantState }),
  note: defineType({}),
  revocation: defineType({ state: grantState }),
});

const grant = (type: RecordAddress, actor: string, role: string): NewRecord => ({
  type,
  value: { actor, role },
});

const otherApprovers = Array.from({ length: 200 }, (_unused, index) => `actor-${String(index)}`);

const services = Layer.provide(Layer.provideMerge(storage, postgres), layerWebCrypto);

describe("stating a state key", () => {
  layer(services, { excludeTestServices: true, timeout: "60 seconds" })((it) => {
    it.effect("refuses an append under a state key its record type doesn't declare", () =>
      Effect.gen(function* refusesUndeclaredKey() {
        const { grant: granting, note } = yield* types;
        const noted = yield* appendTo("runs/undeclared", [{ type: note, value: {} }]);
        const refused = yield* refusal("runs/undeclared", [
          grant(granting, "ana", "approver"),
          { stateKey: held("ana", "approver"), type: note, value: {} },
        ]);
        const { read } = yield* Storage;
        const kept = yield* read({ after: 0, stream: noted.stream });
        expect(refused).toStrictEqual(
          UndeclaredStateKey.make({ declared: Option.none(), stated: held("ana", "approver") }),
        );
        expect(kept).toStrictEqual(noted.records);
      }),
    );

    it.effect("refuses a stated state key other than the one its value gives", () =>
      Effect.gen(function* refusesOtherKey() {
        const { grant: granting } = yield* types;
        const stated = held("eve", "approver");
        const refused = yield* refusal("runs/other-key", [
          { ...grant(granting, "ana", "approver"), stateKey: stated },
        ]);
        const declared = Option.some(held("ana", "approver"));
        expect(refused).toStrictEqual(UndeclaredStateKey.make({ declared, stated }));
      }),
    );

    it.effect("refuses a record whose value lacks a field of its type's state key", () =>
      Effect.gen(function* refusesMissingField() {
        const { grant: granting } = yield* types;
        const refused = yield* refusal("runs/no-role", [
          { type: granting, value: { actor: "ana" } },
        ]);
        expect(refused).toStrictEqual(MissingStateKeyField.make({ declaration: grantState }));
      }),
    );
  });
});

describe("appending records", () => {
  layer(services, { excludeTestServices: true, timeout: "60 seconds" })((it) => {
    it.effect("refuses a record whose type is no record type", () =>
      Effect.gen(function* refusesNonType() {
        const { grant: granting } = yield* types;
        const granted = yield* appendTo("runs/not-a-type", [grant(granting, "ana", "approver")]);
        const [{ address }] = granted.records;
        const refused = yield* refusal("runs/not-a-type", [{ type: address, value: {} }]);
        expect(refused).toStrictEqual(UnknownRecordType.make({ type: address }));
      }),
    );

    it.effect("refuses a record that pins itself without declaring a record type", () =>
      Effect.gen(function* refusesSelfWithoutDeclaration() {
        const refused = yield* refusal("types/undeclared", [
          { type: "itself", value: { state: "none" } },
        ]);
        expect(refused).toMatchObject({ _tag: "UnknownRecordType" });
      }),
    );

    it.effect("reads a stream's records after a position, in order", () =>
      Effect.gen(function* readsAfterPosition() {
        const { note } = yield* types;
        const { stream } = yield* appendTo("runs/read", [{ type: note, value: { line: 1 } }]);
        const { records } = yield* appendTo("runs/read", [
          { type: note, value: { line: 2 } },
          { type: note, value: { line: 3 } },
        ]);
        const { read } = yield* Storage;
        expect(yield* read({ after: 1, stream })).toStrictEqual(records);
      }),
    );
  });
});

describe("finding the newest record under a state key", () => {
  layer(services, { excludeTestServices: true, timeout: "60 seconds" })((it) => {
    it.effect("finds the later of two records appended under one state key", () =>
      Effect.gen(function* findsLaterRecord() {
        const { grant: granting, revocation } = yield* types;
        yield* appendTo("runs/revoked", [grant(granting, "ana", "approver")]);
        const revoked = yield* appendTo("runs/revoked", [
          grant(revocation, "ana", "approver"),
          grant(granting, "ana", "reviewer"),
        ]);
        const { newest } = yield* Storage;
        const { stream } = revoked;
        const found = yield* newest({ key: held("ana", "approver"), stream });
        const missing = yield* newest({ key: held("eve", "approver"), stream });
        expect(found).toStrictEqual(Option.some(revoked.records[0]));
        expect(missing).toStrictEqual(Option.none());
      }),
    );

    it.effect("finds a key's newest record by reading one entry of the state-key index", () =>
      Effect.gen(function* readsOneIndexEntry() {
        const { grant: granting, revocation } = yield* types;
        const { stream } = yield* appendTo("runs/indexed", [
          grant(granting, "ana", "approver"),
          ...otherApprovers.map((actor) => grant(granting, actor, "approver")),
          grant(revocation, "ana", "approver"),
        ]);
        const { logged, plansSince } = yield* Postgres;
        const { newest } = yield* Storage;
        const offset = yield* logged;
        yield* newest({ key: held("ana", "approver"), stream });
        expect(yield* plansSince(offset)).toStrictEqual([
          [
            { index: undefined, node: "Limit", rows: 1 },
            { index: "record_state_key", node: "Index Scan", rows: 1 },
          ],
        ]);
      }),
    );
  });
});
