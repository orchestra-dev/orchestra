import { Effect, Redacted } from "effect";
import type { SecretName } from "./port.ts";
import { SecretNotFound } from "./port.ts";

type Fetched = (
  name: SecretName,
  value: () => Promise<string | undefined>,
) => Effect.Effect<Redacted.Redacted, SecretNotFound>;

const fetchedFrom =
  (isNotFound: (cause: unknown) => boolean): Fetched =>
  (name, value) =>
    Effect.tryPromise({ catch: (cause) => cause, try: value }).pipe(
      Effect.catchIf(isNotFound, () => Effect.fail(SecretNotFound.make({ name })), Effect.die),
      Effect.flatMap((held) =>
        held === undefined
          ? Effect.die(`the secret ${name} holds no text value`)
          : Effect.succeed(Redacted.make(held)),
      ),
    );

export { fetchedFrom };
