import { Effect, FileSystem, Path, Redacted, Schema } from "effect";
import { SecretName, SecretStore, kubernetesSecret } from "@orchestra/app/secrets";
import { describe, expect, it } from "@effect/vitest";
import { NodeServices } from "@effect/platform-node";
import type { PlatformError } from "effect/PlatformError";
import type { SecretNotFound } from "@orchestra/app/secrets";

type Mounted = FileSystem.FileSystem | Path.Path;

const modelKey = Schema.decodeUnknownSync(SecretName)("model-api-key");

const kubeletWrites = (
  directory: string,
  revision: string,
  value: string,
): Effect.Effect<void, PlatformError, Mounted> =>
  Effect.gen(function* writeLikeTheKubelet() {
    const files = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const written = `..${revision}`;
    yield* files.makeDirectory(path.join(directory, written));
    yield* files.writeFileString(path.join(directory, written, "model-api-key"), value);
    yield* files.symlink(written, path.join(directory, "..data_tmp"));
    yield* files.rename(path.join(directory, "..data_tmp"), path.join(directory, "..data"));
    const linked = path.join(directory, "model-api-key");
    const isLinked = yield* files.exists(linked);
    yield* isLinked ? Effect.void : files.symlink(path.join("..data", "model-api-key"), linked);
  });

const read = (
  directory: string,
  name: SecretName,
): Effect.Effect<Redacted.Redacted, SecretNotFound, Mounted> =>
  Effect.gen(function* readSecret() {
    const { get } = yield* SecretStore;
    return yield* get(name);
  }).pipe(Effect.provide(kubernetesSecret(directory)));

const mounted = (
  test: (directory: string) => Effect.Effect<void, unknown, Mounted>,
): Effect.Effect<void, unknown> =>
  Effect.gen(function* inMountedDirectory() {
    const files = yield* FileSystem.FileSystem;
    const directory = yield* files.makeTempDirectoryScoped({ prefix: "secret-mount-" });
    yield* kubeletWrites(directory, "2026_11_29_first", "sk-first");
    yield* test(directory);
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer));

describe("the Kubernetes Secret provider", () => {
  it.effect("reads a secret from the mounted Secret", () =>
    mounted((directory) =>
      Effect.gen(function* readMounted() {
        const secret = yield* read(directory, modelKey);
        expect(Redacted.value(secret)).toBe("sk-first");
      }),
    ),
  );

  it.effect("reads the value the kubelet rotated in at the next use", () =>
    mounted((directory) =>
      Effect.gen(function* readRotated() {
        yield* read(directory, modelKey);
        yield* kubeletWrites(directory, "2026_11_29_second", "sk-second");
        const secret = yield* read(directory, modelKey);
        expect(Redacted.value(secret)).toBe("sk-second");
      }),
    ),
  );

  it.effect("reports a secret the mounted Secret doesn't hold as not found", () =>
    mounted((directory) =>
      Effect.gen(function* readMissing() {
        const name = Schema.decodeUnknownSync(SecretName)("search-api-key");
        const failed = yield* Effect.flip(read(directory, name));
        expect(failed).toStrictEqual({ _tag: "SecretNotFound", name: "search-api-key" });
      }),
    ),
  );
});

describe("a secret name", () => {
  it("is refused when it could leave the mounted Secret's directory", () => {
    expect.assertions(2);
    expect(Schema.is(SecretName)("../token")).toBe(false);
    expect(Schema.is(SecretName)("..data")).toBe(false);
  });
});
