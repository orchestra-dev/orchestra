import { Context, Schema } from "effect";
import type { Effect, Redacted } from "effect";

const SecretName = Schema.String.check(Schema.isPattern(/^[0-9A-Za-z-]{1,127}$/u)).pipe(
  Schema.brand("SecretName"),
);

type SecretName = typeof SecretName.Type;

const SecretNotFound = Schema.TaggedStruct("SecretNotFound", { name: SecretName });

type SecretNotFound = typeof SecretNotFound.Type;

class SecretStore extends Context.Service<
  SecretStore,
  {
    readonly get: (name: SecretName) => Effect.Effect<Redacted.Redacted, SecretNotFound>;
  }
>()("orchestra/secrets/SecretStore") {}

export { SecretName, SecretNotFound, SecretStore };
