import type {
  AppendRefused,
  NewRecord,
  RecordAddress,
  RecordTypeDeclaration,
  StoredRecord,
} from "@orchestra/app/storage";
import { Effect, Layer, ManagedRuntime, Option, Schema } from "effect";
import type { History, Step } from "./histories.ts";
import { Postgres, postgres } from "./postgres.ts";
import { Storage, storage } from "@orchestra/app/storage";
import { afterAll, describe, expect, it } from "@effect/vitest";
import {
  commandStatus,
  completionDeclaration,
  outcomeDeclaration,
  visitDeclaration,
} from "@orchestra/app/status";
import type { CommandStatus } from "@orchestra/app/status";
import { histories } from "./histories.ts";
import { layerWebCrypto } from "effect/crypto/SecureRandom";

interface Types {
  readonly command: RecordAddress;
  readonly outcome: RecordAddress;
  readonly visit: RecordAddress;
}

interface Command {
  readonly address: RecordAddress;
  readonly label: string;
}

type Commands = ReadonlyArray<Command>;

type Seen = Pick<StoredRecord, "address" | "type" | "value">;

type Statuses = Readonly<Record<string, CommandStatus | undefined>>;

interface Replayed {
  readonly closed: ReadonlyArray<string>;
  readonly current: Readonly<Record<string, string>>;
  readonly statuses: Readonly<Record<string, CommandStatus>>;
  readonly visitOf: Readonly<Record<string, string>>;
}

interface Played {
  readonly commands: Commands;
  readonly derived: ReadonlyArray<Statuses>;
  readonly replayed: ReadonlyArray<Statuses>;
}

interface Stage {
  readonly kinds: Types;
  readonly played: Played;
  readonly stream: string;
}

const services = Layer.provide(Layer.provideMerge(storage, postgres), layerWebCrypto);

const runtime = ManagedRuntime.make(services);

const CommandValue = Schema.Struct({ visit: Schema.String });

const OutcomeValue = Schema.Struct({
  command: Schema.String,
  outcome: Schema.Literals(["confirmed", "unresolved"]),
});

const VisitValue = Schema.Struct({
  state: Schema.Literals(["closed", "open"]),
  visit: Schema.String,
});

const appendTo = (
  name: string,
  written: NewRecord,
): Effect.Effect<RecordAddress, AppendRefused, Postgres | Storage> =>
  Effect.gen(function* appended() {
    const { append } = yield* Storage;
    const { project } = yield* Postgres;
    const { records } = yield* append({ records: [written], stream: { name, project } });
    return records[0].address;
  });

const installed = (
  declaration: RecordTypeDeclaration,
): Effect.Effect<RecordAddress, AppendRefused, Postgres | Storage> =>
  Effect.gen(function* installType() {
    const meta = yield* appendTo("types", { type: "itself", value: {} });
    return yield* appendTo("types", { type: meta, value: declaration });
  });

const types: Effect.Effect<Types, AppendRefused, Postgres | Storage> = Effect.all({
  command: installed(completionDeclaration),
  outcome: installed(outcomeDeclaration),
  visit: installed(visitDeclaration),
});

const recordOf = (kinds: Types, commands: Commands, step: Step): NewRecord => {
  if ("command" in step) {
    return { type: kinds.command, value: { visit: step.visit } };
  }
  if ("outcome" in step) {
    const command = commands.find(({ label }) => label === step.of)?.address.id;
    return { type: kinds.outcome, value: { command, outcome: step.outcome } };
  }
  return { type: kinds.visit, value: step };
};

const replayedCommand = (state: Replayed, { address: { id }, value }: Seen): Replayed => {
  const { visit } = Schema.decodeUnknownSync(CommandValue)(value);
  const previous = state.current[visit];
  const superseded = previous === undefined ? {} : { [previous]: "obsolete" as const };
  const status = state.closed.includes(visit) ? "obsolete" : "pending";
  return {
    ...state,
    current: { ...state.current, [visit]: id },
    statuses: { ...state.statuses, ...superseded, [id]: status },
    visitOf: { ...state.visitOf, [id]: visit },
  };
};

const replayedOutcome = (state: Replayed, { value }: Seen): Replayed => {
  const { command, outcome } = Schema.decodeUnknownSync(OutcomeValue)(value);
  const visit = state.visitOf[command] ?? "";
  const live = state.current[visit] === command && !state.closed.includes(visit);
  return { ...state, statuses: { ...state.statuses, [command]: live ? outcome : "obsolete" } };
};

const replayedVisit = (state: Replayed, { value }: Seen): Replayed => {
  const { state: visitState, visit } = Schema.decodeUnknownSync(VisitValue)(value);
  const command = state.current[visit] ?? "";
  if (visitState === "open") {
    return state;
  }
  const fenced = state.statuses[command] === "pending" ? { [command]: "obsolete" as const } : {};
  return {
    ...state,
    closed: [...state.closed, visit],
    statuses: { ...state.statuses, ...fenced },
  };
};

const replayed = (kinds: Types, state: Replayed, seen: Seen): Replayed => {
  if (seen.type.id === kinds.command.id) {
    return replayedCommand(state, seen);
  }
  if (seen.type.id === kinds.outcome.id) {
    return replayedOutcome(state, seen);
  }
  return replayedVisit(state, seen);
};

const replay = (
  kinds: Types,
  stream: string,
  commands: Commands,
): Effect.Effect<Statuses, never, Storage> =>
  Effect.gen(function* replayStream() {
    const { read } = yield* Storage;
    let state: Replayed = { closed: [], current: {}, statuses: {}, visitOf: {} };
    for (const seen of yield* read({ after: 0, stream })) {
      state = replayed(kinds, state, seen);
    }
    const { statuses } = state;
    return Object.fromEntries(commands.map(({ address, label }) => [label, statuses[address.id]]));
  });

const derived = (commands: Commands): Effect.Effect<Statuses, never, Storage> =>
  Effect.all(
    Object.fromEntries(
      commands.map(({ address, label }) => [
        label,
        Effect.map(commandStatus(address), Option.getOrUndefined),
      ]),
    ),
  );

const played = (
  { kinds, played: { commands, ...before }, stream }: Stage,
  step: Step,
): Effect.Effect<Played, AppendRefused, Postgres | Storage> =>
  Effect.gen(function* appendAndRead() {
    const address = yield* appendTo(stream, recordOf(kinds, commands, step));
    const known = "command" in step ? [...commands, { address, label: step.command }] : commands;
    return {
      commands: known,
      derived: [...before.derived, yield* derived(known)],
      replayed: [...before.replayed, yield* replay(kinds, address.stream, known)],
    };
  });

const play = (
  { steps }: History,
  index: number,
): Effect.Effect<Played, AppendRefused, Postgres | Storage> =>
  Effect.gen(function* playHistory() {
    const kinds = yield* types;
    const stream = `runs/${String(index)}`;
    const start: Played = { commands: [], derived: [], replayed: [] };
    return yield* Effect.reduce(
      steps,
      () => start,
      (before, step) => played({ kinds, played: before, stream }, step),
    );
  });

describe("deriving a completion command's status", () => {
  afterAll(async () => runtime.dispose());

  for (const [index, history] of histories.entries()) {
    it.effect(
      history.name,
      () =>
        Effect.gen(function* derivesAsReplayed() {
          const context = yield* runtime.contextEffect;
          const { derived: derivedAtEachStep, replayed: replayedAtEachStep } =
            yield* Effect.provideContext(play(history, index), context);
          expect(derivedAtEachStep.at(-1)).toStrictEqual(history.expected);
          expect(derivedAtEachStep).toStrictEqual(replayedAtEachStep);
        }),
      60_000,
    );
  }
});
