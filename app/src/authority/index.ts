import type {
  AppendRefused,
  Appended,
  RecordAddress,
  RecordTypeDeclaration,
  StateKey,
} from "@orchestra/app/storage";
import { Effect, Option, Schema } from "effect";
import { Storage } from "@orchestra/app/storage";

const grantStream = "grants";

const grantState = { fields: ["actor", "role"], namespace: "grant" } as const;

const grantDeclaration = { state: grantState } as const satisfies RecordTypeDeclaration;

const Grant = Schema.Struct({ actor: Schema.NonEmptyString, role: Schema.NonEmptyString });

type Grant = typeof Grant.Type;

const GrantRecord = Schema.Struct({
  ...Grant.fields,
  kind: Schema.Literals(["grant", "revocation"]),
});

type GrantRecord = typeof GrantRecord.Type;

const NotHeld = Schema.TaggedStruct("NotHeld", { grant: Grant });

type NotHeld = typeof NotHeld.Type;

interface GrantWrite {
  readonly grant: Grant;
  readonly project: string;
  readonly type: RecordAddress;
}

interface GrantCheck {
  readonly grant: Grant;
  readonly grants: string;
}

const grantKey = ({ actor, role }: Grant): StateKey => ({
  fields: { actor, role },
  namespace: grantState.namespace,
});

const appendGrantRecord = (
  kind: GrantRecord["kind"],
  { grant: held, project, type }: GrantWrite,
): Effect.Effect<Appended, AppendRefused, Storage> =>
  Effect.gen(function* appendToGrantStream() {
    const { append } = yield* Storage;
    const value: GrantRecord = { ...held, kind };
    return yield* append({
      records: [{ type, value }],
      stream: { name: grantStream, project },
    });
  });

const grant = (write: GrantWrite): Effect.Effect<Appended, AppendRefused, Storage> =>
  appendGrantRecord("grant", write);

const revoke = (write: GrantWrite): Effect.Effect<Appended, AppendRefused, Storage> =>
  appendGrantRecord("revocation", write);

const isHeld = (value: unknown): boolean =>
  Option.exists(Schema.decodeUnknownOption(GrantRecord)(value), ({ kind }) => kind === "grant");

const authorize = ({ grant: held, grants }: GrantCheck): Effect.Effect<void, NotHeld, Storage> =>
  Effect.gen(function* checkCurrentGrant() {
    const { newest } = yield* Storage;
    const current = yield* newest({ key: grantKey(held), stream: grants });
    const isCurrent = Option.isSome(current) && isHeld(current.value.value);
    return yield* isCurrent ? Effect.void : Effect.fail(NotHeld.make({ grant: held }));
  });

export { Grant, NotHeld, authorize, grant, grantDeclaration, revoke };
export type { GrantWrite };
