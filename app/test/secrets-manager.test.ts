import { Effect, FileSystem, Path, Redacted, Ref, Schema } from "effect";
import { HttpServer, HttpServerRequest, HttpServerResponse } from "effect/http";
import { NodeHttpServer, NodeServices } from "@effect/platform-node";
import { SecretName, SecretStore, secretsManager } from "@orchestra/app/secrets";
import { afterEach, describe, expect, it, vi } from "@effect/vitest";
import type { Scope } from "effect";
import type { SecretNotFound } from "@orchestra/app/secrets";

interface Held {
  readonly signedWith: ReadonlyArray<string>;
  readonly values: Readonly<Record<string, string>>;
}

interface FakeAws {
  readonly holds: (value: string) => Effect.Effect<void>;
  readonly serve: () => Effect.Effect<
    HttpServerResponse.HttpServerResponse,
    never,
    HttpServerRequest.HttpServerRequest
  >;
  readonly signedWith: () => Effect.Effect<ReadonlyArray<string>>;
}

type Pod = FileSystem.FileSystem | Path.Path | Scope.Scope;

const podToken = "eks-pod-identity-token";

const podKeyId = "ASIAPODIDENTITY";

const ok = 200;

const unauthorized = 401;

const badRequest = 400;

const modelKey = Schema.decodeUnknownSync(SecretName)("model-api-key");

const GetSecretValue = Schema.fromJsonString(Schema.Struct({ SecretId: Schema.String }));

const json = (status: number, body: unknown): HttpServerResponse.HttpServerResponse =>
  HttpServerResponse.jsonUnsafe(body, { contentType: "application/x-amz-json-1.1", status });

const podIdentityAgent = (
  authorization: string | undefined,
): HttpServerResponse.HttpServerResponse =>
  json(authorization === podToken ? ok : unauthorized, {
    AccessKeyId: podKeyId,
    Expiration: "2999-01-01T00:00:00Z",
    SecretAccessKey: "pod-identity-secret",
    Token: "pod-identity-session",
  });

const secretValue = (
  name: string,
  value: string | undefined,
): HttpServerResponse.HttpServerResponse =>
  value === undefined
    ? json(badRequest, {
        __type: "ResourceNotFoundException",
        message: "Secrets Manager can't find the specified secret.",
      })
    : json(ok, { Name: name, SecretString: value });

const fakeAws: Effect.Effect<FakeAws> = Effect.gen(function* makeFakeAws() {
  const held = yield* Ref.make<Held>({ signedWith: [], values: {} });
  return {
    holds: (value) => Ref.update(held, (state) => ({ ...state, values: { [modelKey]: value } })),
    serve: () =>
      Effect.gen(function* serveLikeAws() {
        const request = yield* HttpServerRequest.HttpServerRequest;
        const { authorization } = request.headers;
        if (request.url === "/pod-identity") {
          return podIdentityAgent(authorization);
        }
        const { SecretId: name } = yield* Schema.decodeEffect(GetSecretValue)(yield* request.text);
        const { values } = yield* Ref.updateAndGet(held, (state) => ({
          ...state,
          signedWith: [...state.signedWith, authorization ?? ""],
        }));
        return secretValue(name, values[name]);
      }).pipe(Effect.orDie),
    signedWith: () => Effect.map(Ref.get(held), ({ signedWith }) => signedWith),
  };
});

const podEnvironment = (origin: string): Effect.Effect<void, unknown, Pod> =>
  Effect.gen(function* stubPodEnvironment() {
    const files = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = yield* files.makeTempDirectoryScoped({ prefix: "pod-identity-" });
    const tokenFile = path.join(directory, "eks-pod-identity-token");
    yield* files.writeFileString(tokenFile, podToken);
    const environment = {
      AWS_ACCESS_KEY_ID: undefined,
      AWS_CONFIG_FILE: path.join(directory, "no-config"),
      AWS_CONTAINER_AUTHORIZATION_TOKEN_FILE: tokenFile,
      AWS_CONTAINER_CREDENTIALS_FULL_URI: `${origin}/pod-identity`,
      AWS_EC2_METADATA_DISABLED: "true",
      AWS_ENDPOINT_URL_SECRETS_MANAGER: origin,
      AWS_PROFILE: undefined,
      AWS_REGION: "eu-north-1",
      AWS_SECRET_ACCESS_KEY: undefined,
      AWS_SHARED_CREDENTIALS_FILE: path.join(directory, "no-credentials"),
    };
    for (const [name, value] of Object.entries(environment)) {
      vi.stubEnv(name, value);
    }
  });

const inPodWithIdentity = (
  test: (fake: FakeAws) => Effect.Effect<void, unknown, SecretStore>,
): Effect.Effect<void, unknown> =>
  Effect.gen(function* inPod() {
    const fake = yield* fakeAws;
    yield* HttpServer.serveEffect(fake.serve());
    yield* podEnvironment(yield* HttpServer.addressFormattedWith(Effect.succeed));
    yield* test(fake).pipe(Effect.provide(secretsManager));
  }).pipe(Effect.scoped, Effect.provide([NodeHttpServer.layerTest, NodeServices.layer]));

const read = (name: SecretName): Effect.Effect<Redacted.Redacted, SecretNotFound, SecretStore> =>
  Effect.gen(function* readSecret() {
    const { get } = yield* SecretStore;
    return yield* get(name);
  });

describe("the AWS Secrets Manager provider", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.effect("reads a secret with the pod's EKS Pod Identity credentials", () =>
    inPodWithIdentity(({ holds, signedWith }) =>
      Effect.gen(function* readWithPodIdentity() {
        yield* holds("sk-first");
        const secret = yield* read(modelKey);
        expect(Redacted.value(secret)).toBe("sk-first");
        expect(yield* signedWith()).toStrictEqual([
          expect.stringContaining(`Credential=${podKeyId}/`),
        ]);
      }),
    ),
  );

  it.effect("reads the rotated value at the next use", () =>
    inPodWithIdentity(({ holds }) =>
      Effect.gen(function* readRotated() {
        yield* holds("sk-first");
        yield* read(modelKey);
        yield* holds("sk-second");
        const secret = yield* read(modelKey);
        expect(Redacted.value(secret)).toBe("sk-second");
      }),
    ),
  );

  it.effect("reports a secret Secrets Manager doesn't hold as not found", () =>
    inPodWithIdentity(() =>
      Effect.gen(function* readMissing() {
        const failed = yield* Effect.flip(read(modelKey));
        expect(failed).toStrictEqual({ _tag: "SecretNotFound", name: "model-api-key" });
      }),
    ),
  );
});
