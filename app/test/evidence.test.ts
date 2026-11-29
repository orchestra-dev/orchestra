import type {
  AppendRefused,
  NewestRequest,
  RecordAddress,
  RecordTypeDeclaration,
  StateKey,
  StoredRecord,
} from "@orchestra/app/storage";
import { Effect, Layer, Ref } from "effect";
import type { Grant, GrantWrite } from "@orchestra/app/authority";
import { NotHeld, grant, grantDeclaration, revoke } from "@orchestra/app/authority";
import { Postgres, postgres } from "./postgres.ts";
import { Storage, storage } from "@orchestra/app/storage";
import { expect, it } from "@effect/vitest";
import type { EvidenceRead } from "@orchestra/app/evidence";
import { TestClock } from "effect/testing";
import { layerWebCrypto } from "effect/crypto/SecureRandom";
import { readEvidence } from "@orchestra/app/evidence";

interface Setting {
  readonly grantType: RecordAddress;
  readonly observation: StoredRecord;
  readonly project: string;
}

type StorageCall = { readonly get: RecordAddress } | { readonly newest: NewestRequest };

const runGrant = { actor: "review-agent", role: "evidence-reader" } as const;

const readerGrant = { actor: "jim", role: "evidence-reader" } as const;

const heldKey = ({ actor, role }: Grant): StateKey => ({
  fields: { actor, role },
  namespace: "grant",
});

const services = Layer.provide(Layer.provideMerge(storage, postgres), layerWebCrypto);

const timeout = 60_000;

const installed = (
  declaration: RecordTypeDeclaration,
): Effect.Effect<RecordAddress, AppendRefused, Postgres | Storage> =>
  Effect.gen(function* installType() {
    const { append } = yield* Storage;
    const { project } = yield* Postgres;
    const stream = { name: "types", project };
    const meta = yield* append({ records: [{ type: "itself", value: {} }], stream });
    const appended = yield* append({
      records: [{ type: meta.records[0].address, value: declaration }],
      stream,
    });
    return appended.records[0].address;
  });

const setting: Effect.Effect<Setting, AppendRefused, Postgres | Storage> = Effect.gen(
  function* setUp() {
    const { project } = yield* Postgres;
    const grantType = yield* installed(grantDeclaration);
    const observationType = yield* installed({});
    const { append } = yield* Storage;
    const observed = yield* append({
      records: [{ type: observationType, value: { text: "approved B" } }],
      stream: { name: "observations/teams", project },
    });
    return { grantType, observation: observed.records[0], project };
  },
);

const write = (
  { grantType, project }: Pick<Setting, "grantType" | "project">,
  held: Grant,
): GrantWrite => ({
  grant: held,
  project,
  type: grantType,
});

const evidenceRead = (grants: string, record: RecordAddress): EvidenceRead => ({
  grants,
  reader: readerGrant,
  record,
  run: runGrant,
});

it.effect(
  "denies an evidence read after a committed revocation of the reader's grant",
  () =>
    Effect.gen(function* deniesAfterReaderRevoked() {
      const given = yield* setting;
      yield* grant(write(given, runGrant));
      const { stream: grants } = yield* grant(write(given, readerGrant));
      const before = yield* readEvidence(evidenceRead(grants, given.observation.address));
      yield* revoke(write(given, readerGrant));
      const after = yield* Effect.flip(
        readEvidence(evidenceRead(grants, given.observation.address)),
      );
      expect(before).toStrictEqual(given.observation);
      expect(after).toStrictEqual(NotHeld.make({ grant: readerGrant }));
    }).pipe(Effect.provide(services), TestClock.withLive),
  timeout,
);

it.effect(
  "denies an evidence read after a committed revocation of the run's grant",
  () =>
    Effect.gen(function* deniesAfterRunRevoked() {
      const given = yield* setting;
      yield* grant(write(given, readerGrant));
      const { stream: grants } = yield* grant(write(given, runGrant));
      yield* readEvidence(evidenceRead(grants, given.observation.address));
      yield* revoke(write(given, runGrant));
      const after = yield* Effect.flip(
        readEvidence(evidenceRead(grants, given.observation.address)),
      );
      expect(after).toStrictEqual(NotHeld.make({ grant: runGrant }));
    }).pipe(Effect.provide(services), TestClock.withLive),
  timeout,
);

it.effect(
  "reads the run's and the reader's current grants by state key from the grant stream",
  () =>
    Effect.gen(function* readsGrantsByKey() {
      const given = yield* setting;
      yield* grant(write(given, runGrant));
      const { stream: grants } = yield* grant(write(given, readerGrant));
      const calls = yield* Ref.make<ReadonlyArray<StorageCall>>([]);
      const real = yield* Storage;
      const recorded = Storage.of({
        ...real,
        get: (address) =>
          Ref.update(calls, (made) => [...made, { get: address }]).pipe(
            Effect.andThen(real.get(address)),
          ),
        newest: (request) =>
          Ref.update(calls, (made) => [...made, { newest: request }]).pipe(
            Effect.andThen(real.newest(request)),
          ),
      });
      yield* readEvidence(evidenceRead(grants, given.observation.address)).pipe(
        Effect.provideService(Storage, recorded),
      );
      expect(yield* Ref.get(calls)).toStrictEqual([
        { newest: { key: heldKey(runGrant), stream: grants } },
        { newest: { key: heldKey(readerGrant), stream: grants } },
        { get: given.observation.address },
      ]);
    }).pipe(Effect.provide(services), TestClock.withLive),
  timeout,
);
