import { Effect, FileSystem, Layer, Path, Redacted } from "effect";
import { SecretNotFound, SecretStore } from "./port.ts";

const mountedSecret = (
  directory: string,
): Effect.Effect<SecretStore["Service"], never, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* readEachUseFromTheMount() {
    const files = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    return {
      get: (name) =>
        files.readFileString(path.join(directory, name)).pipe(
          Effect.map((value) => Redacted.make(value)),
          Effect.catchReason("PlatformError", "NotFound", () =>
            Effect.fail(SecretNotFound.make({ name })),
          ),
          Effect.catchTag("PlatformError", Effect.die),
        ),
    };
  });

const kubernetesSecret = (
  directory: string,
): Layer.Layer<SecretStore, never, FileSystem.FileSystem | Path.Path> =>
  Layer.effect(SecretStore, mountedSecret(directory));

export { kubernetesSecret };
