import { Effect, Option, Schema } from "effect";
import type { RecordAddress, RecordTypeDeclaration, StateKey } from "@orchestra/app/storage";
import { Storage } from "@orchestra/app/storage";

const completionState = { fields: ["visit"], namespace: "complete-visit" } as const;

const outcomeState = { fields: ["command"], namespace: "outcome" } as const;

const visitState = { fields: ["visit"], namespace: "visit" } as const;

const completionDeclaration = {
  state: completionState,
} as const satisfies RecordTypeDeclaration;

const outcomeDeclaration = { state: outcomeState } as const satisfies RecordTypeDeclaration;

const visitDeclaration = { state: visitState } as const satisfies RecordTypeDeclaration;

const CompletionCommand = Schema.Struct({ visit: Schema.String });

const Outcome = Schema.Struct({
  command: Schema.String,
  outcome: Schema.Literals(["confirmed", "unresolved"]),
});

const VisitState = Schema.Struct({
  state: Schema.Literals(["closed", "open"]),
  visit: Schema.String,
});

type CommandStatus = "confirmed" | "obsolete" | "pending" | "unresolved";

interface Located {
  readonly position: number;
  readonly value: unknown;
}

const newestUnder = (
  stream: string,
  key: StateKey,
): Effect.Effect<Option.Option<Located>, never, Storage> =>
  Effect.gen(function* findNewest() {
    const { newest } = yield* Storage;
    const found = yield* newest({ key, stream });
    return Option.isSome(found)
      ? Option.some({ position: found.value.position, value: found.value.value })
      : Option.none();
  });

const isCurrent = (
  { id, stream }: RecordAddress,
  visit: string,
): Effect.Effect<boolean, never, Storage> =>
  Effect.gen(function* checkCurrent() {
    const { newest } = yield* Storage;
    const key = { fields: { visit }, namespace: completionState.namespace };
    const current = yield* newest({ key, stream });
    return Option.isSome(current) && current.value.address.id === id;
  });

const closedAt = (
  stream: string,
  visit: string,
): Effect.Effect<Option.Option<number>, never, Storage> =>
  Effect.gen(function* findClosure() {
    const key = { fields: { visit }, namespace: visitState.namespace };
    const found = yield* newestUnder(stream, key);
    if (Option.isNone(found)) {
      return Option.none();
    }
    const { state } = yield* Effect.orDie(
      Schema.decodeUnknownEffect(VisitState)(found.value.value),
    );
    return state === "closed" ? Option.some(found.value.position) : Option.none();
  });

interface Answered {
  readonly outcome: "confirmed" | "unresolved";
  readonly position: number;
}

const outcomeOf = ({
  id,
  stream,
}: RecordAddress): Effect.Effect<Option.Option<Answered>, never, Storage> =>
  Effect.gen(function* findOutcome() {
    const key = { fields: { command: id }, namespace: outcomeState.namespace };
    const found = yield* newestUnder(stream, key);
    if (Option.isNone(found)) {
      return Option.none();
    }
    const { outcome } = yield* Effect.orDie(Schema.decodeUnknownEffect(Outcome)(found.value.value));
    return Option.some({ outcome, position: found.value.position });
  });

const statusOf = (
  command: RecordAddress,
  visit: string,
): Effect.Effect<CommandStatus, never, Storage> =>
  Effect.gen(function* deriveStatus() {
    if (!(yield* isCurrent(command, visit))) {
      return "obsolete";
    }
    const closure = yield* closedAt(command.stream, visit);
    const answered = yield* outcomeOf(command);
    const counted = Option.filter(answered, ({ position }) =>
      Option.match(closure, { onNone: () => true, onSome: (closed) => position < closed }),
    );
    return Option.match(counted, {
      onNone: () => (Option.isSome(closure) ? "obsolete" : "pending"),
      onSome: ({ outcome }) => outcome,
    });
  });

const commandStatus = (
  command: RecordAddress,
): Effect.Effect<Option.Option<CommandStatus>, never, Storage> =>
  Effect.gen(function* readCommand() {
    const { get } = yield* Storage;
    const found = yield* get(command);
    if (Option.isNone(found)) {
      return Option.none();
    }
    const { visit } = yield* Effect.orDie(
      Schema.decodeUnknownEffect(CompletionCommand)(found.value.value),
    );
    return Option.some(yield* statusOf(command, visit));
  });

export { commandStatus, completionDeclaration, outcomeDeclaration, visitDeclaration };
export type { CommandStatus };
