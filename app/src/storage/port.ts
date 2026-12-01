import { Context, Schema } from "effect";
import type { Effect, Option } from "effect";

const beforeFirstRecord = 0;

const Uuid = Schema.String.check(Schema.isUUID());

const Position = Schema.Int.check(Schema.isGreaterThanOrEqualTo(beforeFirstRecord));

const RecordAddress = Schema.Struct({ id: Uuid, stream: Uuid });

type RecordAddress = typeof RecordAddress.Type;

const StreamName = Schema.Struct({ name: Schema.NonEmptyString, project: Uuid });

const StateKey = Schema.Struct({
  fields: Schema.Record(Schema.String, Schema.String),
  namespace: Schema.NonEmptyString,
});

type StateKey = typeof StateKey.Type;

const StateDeclaration = Schema.Struct({
  fields: Schema.NonEmptyArray(Schema.NonEmptyString),
  namespace: Schema.NonEmptyString,
});

type StateDeclaration = typeof StateDeclaration.Type;

const RecordTypeDeclaration = Schema.Struct({ state: Schema.optionalKey(StateDeclaration) });

type RecordTypeDeclaration = typeof RecordTypeDeclaration.Type;

const NewRecord = Schema.Struct({
  stateKey: Schema.optionalKey(StateKey),
  type: Schema.Union([RecordAddress, Schema.Literal("itself")]),
  value: Schema.Unknown,
});

type NewRecord = typeof NewRecord.Type;

const StoredRecord = Schema.Struct({
  address: RecordAddress,
  position: Position,
  recordedAt: Schema.DateTimeUtcFromDate,
  type: RecordAddress,
  value: Schema.Unknown,
});

type StoredRecord = typeof StoredRecord.Type;

const AppendRequest = Schema.Struct({
  records: Schema.NonEmptyArray(NewRecord),
  stream: StreamName,
});

type AppendRequest = typeof AppendRequest.Type;

const Appended = Schema.Struct({
  records: Schema.NonEmptyArray(StoredRecord),
  stream: Uuid,
});

type Appended = typeof Appended.Type;

const ReadRequest = Schema.Struct({ after: Position, stream: Uuid });

type ReadRequest = typeof ReadRequest.Type;

const NewestRequest = Schema.Struct({ key: StateKey, stream: Uuid });

type NewestRequest = typeof NewestRequest.Type;

const UnknownRecordType = Schema.TaggedStruct("UnknownRecordType", { type: RecordAddress });

type UnknownRecordType = typeof UnknownRecordType.Type;

const UndeclaredStateKey = Schema.TaggedStruct("UndeclaredStateKey", {
  declared: Schema.Option(StateKey),
  stated: StateKey,
});

type UndeclaredStateKey = typeof UndeclaredStateKey.Type;

const MissingStateKeyField = Schema.TaggedStruct("MissingStateKeyField", {
  declaration: StateDeclaration,
});

type MissingStateKeyField = typeof MissingStateKeyField.Type;

const AppendRefused = Schema.Union([MissingStateKeyField, UndeclaredStateKey, UnknownRecordType]);

type AppendRefused = typeof AppendRefused.Type;

class Storage extends Context.Service<
  Storage,
  {
    readonly append: (request: AppendRequest) => Effect.Effect<Appended, AppendRefused>;
    readonly get: (address: RecordAddress) => Effect.Effect<Option.Option<StoredRecord>>;
    readonly newest: (request: NewestRequest) => Effect.Effect<Option.Option<StoredRecord>>;
    readonly read: (request: ReadRequest) => Effect.Effect<ReadonlyArray<StoredRecord>>;
  }
>()("orchestra/storage/Storage") {}

export {
  AppendRefused,
  AppendRequest,
  Appended,
  MissingStateKeyField,
  NewRecord,
  NewestRequest,
  ReadRequest,
  RecordAddress,
  RecordTypeDeclaration,
  StateDeclaration,
  StateKey,
  Storage,
  StoredRecord,
  UndeclaredStateKey,
  UnknownRecordType,
};
