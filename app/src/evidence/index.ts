import { Effect, Schema } from "effect";
import type { Grant, NotHeld } from "@orchestra/app/authority";
import { RecordAddress, Storage } from "@orchestra/app/storage";
import type { StoredRecord } from "@orchestra/app/storage";
import { authorize } from "@orchestra/app/authority";

const NoSuchRecord = Schema.TaggedStruct("NoSuchRecord", { address: RecordAddress });

type NoSuchRecord = typeof NoSuchRecord.Type;

interface EvidenceRead {
  readonly grants: string;
  readonly reader: Grant;
  readonly record: RecordAddress;
  readonly run: Grant;
}

const readEvidence = ({
  grants,
  reader,
  record,
  run,
}: EvidenceRead): Effect.Effect<StoredRecord, NoSuchRecord | NotHeld, Storage> =>
  Effect.gen(function* disclose() {
    yield* authorize({ grant: run, grants });
    yield* authorize({ grant: reader, grants });
    const { get } = yield* Storage;
    const found = yield* get(record);
    return yield* Effect.fromOption(found).pipe(
      Effect.mapError(() => NoSuchRecord.make({ address: record })),
    );
  });

export { NoSuchRecord, readEvidence };
export type { EvidenceRead };
