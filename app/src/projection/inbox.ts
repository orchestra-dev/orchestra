import { Context, Schema } from "effect";
import type { Effect } from "effect";
import { RecordAddress } from "@orchestra/app/storage";

const InboxDefinition = Schema.Struct({ decision: RecordAddress, visit: RecordAddress });

type InboxDefinition = typeof InboxDefinition.Type;

const Waiting = Schema.Struct({ visit: RecordAddress });

type Waiting = typeof Waiting.Type;

const Applied = Schema.Struct({ position: Schema.Int, stream: RecordAddress.fields.stream });

type Applied = typeof Applied.Type;

class ReviewInbox extends Context.Service<
  ReviewInbox,
  {
    readonly applied: Effect.Effect<ReadonlyArray<Applied>>;
    readonly catchUp: Effect.Effect<void>;
    readonly rebuild: Effect.Effect<void>;
    readonly waiting: Effect.Effect<ReadonlyArray<Waiting>>;
  }
>()("orchestra/projection/ReviewInbox") {}

export { Applied, InboxDefinition, ReviewInbox, Waiting };
