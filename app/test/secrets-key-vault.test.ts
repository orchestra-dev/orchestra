import { Effect, FileSystem, Path, Redacted, Ref, Schema } from "effect";
import type { HttpClient, PipelineRequest, PipelineResponse } from "@azure/core-rest-pipeline";
import { SecretName, SecretStore, keyVault } from "@orchestra/app/secrets";
import { afterEach, describe, expect, it, vi } from "@effect/vitest";
import { NodeServices } from "@effect/platform-node";
import type { Scope } from "effect";
import type { SecretNotFound } from "@orchestra/app/secrets";
import { createHttpHeaders } from "@azure/core-rest-pipeline";

interface Held {
  readonly assertions: ReadonlyArray<string>;
  readonly bearers: ReadonlyArray<string>;
  readonly values: Readonly<Record<string, string>>;
}

interface FakeAzure {
  readonly holds: (value: string) => Effect.Effect<void>;
  readonly httpClient: HttpClient;
  readonly seen: () => Effect.Effect<Held>;
}

interface Reply {
  readonly body: unknown;
  readonly headers: Readonly<Record<string, string>>;
  readonly status: number;
}

type Pod = FileSystem.FileSystem | Path.Path | Scope.Scope;

const vaultUrl = "https://orchestra-pilot.vault.azure.net";

const tenant = "72f988bf-86f1-41af-91ab-2d7cd011db47";

const clientId = "5b2c7f0e-1d4a-4c9b-9a51-3f0d6c1e8a27";

const tokenEndpoint = `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`;

const challenge = `Bearer authorization="https://login.microsoftonline.com/${tenant}", resource="https://vault.azure.net"`;

const serviceAccountToken = "projected-service-account-token";

const accessToken = "key-vault-access-token";

const json = { "content-type": "application/json" } as const;

const ok = 200;

const badRequest = 400;

const unauthorized = 401;

const notFound = 404;

const modelKey = Schema.decodeUnknownSync(SecretName)("model-api-key");

const vaultReply = (url: string, value: string | undefined): Reply => {
  const name = new URL(url).pathname.split("/").at(-2) ?? "";
  const missing = { error: { code: "SecretNotFound", message: "No secret by that name." } };
  const held = { attributes: { enabled: true }, id: `${vaultUrl}/secrets/${name}/1`, value };
  return value === undefined
    ? { body: missing, headers: json, status: notFound }
    : { body: held, headers: json, status: ok };
};

const tokenReply = (url: string, form: URLSearchParams): Reply => {
  const isWorkload = url.startsWith(tokenEndpoint) && form.get("client_id") === clientId;
  const issued = { access_token: accessToken, expires_in: 3600, token_type: "Bearer" };
  return isWorkload
    ? { body: issued, headers: json, status: ok }
    : { body: { error: "invalid_client" }, headers: json, status: badRequest };
};

const answer = (held: Ref.Ref<Held>, request: PipelineRequest): Effect.Effect<Reply> => {
  const bearer = request.headers.get("authorization");
  if (!request.url.startsWith(vaultUrl)) {
    const form = new URLSearchParams(typeof request.body === "string" ? request.body : "");
    const assertion = form.get("client_assertion") ?? "";
    return Ref.update(held, (state) => ({
      ...state,
      assertions: [...state.assertions, assertion],
    })).pipe(Effect.as(tokenReply(request.url, form)));
  }
  if (bearer === undefined) {
    return Effect.succeed({
      body: {},
      headers: { "www-authenticate": challenge },
      status: unauthorized,
    });
  }
  return Ref.updateAndGet(held, (state) => ({
    ...state,
    bearers: [...state.bearers, bearer],
  })).pipe(Effect.map(({ values }) => vaultReply(request.url, values[modelKey])));
};

const respond = (request: PipelineRequest, { body, headers, status }: Reply): PipelineResponse => ({
  bodyAsText: JSON.stringify(body),
  headers: createHttpHeaders(headers),
  request,
  status,
});

const fakeAzure: Effect.Effect<FakeAzure> = Effect.map(
  Ref.make<Held>({ assertions: [], bearers: [], values: {} }),
  (held) => ({
    holds: (value) => Ref.update(held, (state) => ({ ...state, values: { [modelKey]: value } })),
    httpClient: {
      sendRequest: async (request) =>
        Effect.runPromise(Effect.map(answer(held, request), (reply) => respond(request, reply))),
    },
    seen: () => Ref.get(held),
  }),
);

const workloadEnvironment: Effect.Effect<void, unknown, Pod> = Effect.gen(
  function* stubWorkloadEnvironment() {
    const files = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = yield* files.makeTempDirectoryScoped({ prefix: "workload-identity-" });
    const tokenFile = path.join(directory, "azure-identity-token");
    yield* files.writeFileString(tokenFile, serviceAccountToken);
    const environment = {
      AZURE_AUTHORITY_HOST: "https://login.microsoftonline.com/",
      AZURE_CLIENT_ID: clientId,
      AZURE_FEDERATED_TOKEN_FILE: tokenFile,
      AZURE_TENANT_ID: tenant,
    };
    for (const [name, value] of Object.entries(environment)) {
      vi.stubEnv(name, value);
    }
  },
);

const inPodWithWorkloadIdentity = (
  test: (fake: FakeAzure) => Effect.Effect<void, unknown, SecretStore>,
): Effect.Effect<void, unknown> =>
  Effect.gen(function* inPod() {
    const fake = yield* fakeAzure;
    yield* workloadEnvironment;
    const provider = keyVault({ httpClient: fake.httpClient, vaultUrl });
    yield* test(fake).pipe(Effect.provide(provider));
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer));

const read = (name: SecretName): Effect.Effect<Redacted.Redacted, SecretNotFound, SecretStore> =>
  Effect.gen(function* readSecret() {
    const { get } = yield* SecretStore;
    return yield* get(name);
  });

describe("the Azure Key Vault provider", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.effect("reads a secret with the pod's workload identity", () =>
    inPodWithWorkloadIdentity(({ holds, seen }) =>
      Effect.gen(function* readWithWorkloadIdentity() {
        yield* holds("sk-first");
        const secret = yield* read(modelKey);
        expect(Redacted.value(secret)).toBe("sk-first");
        const { assertions, bearers } = yield* seen();
        expect(assertions).toStrictEqual([serviceAccountToken]);
        expect(bearers).toStrictEqual([`Bearer ${accessToken}`]);
      }),
    ),
  );

  it.effect("reads the rotated value at the next use", () =>
    inPodWithWorkloadIdentity(({ holds }) =>
      Effect.gen(function* readRotated() {
        yield* holds("sk-first");
        yield* read(modelKey);
        yield* holds("sk-second");
        const secret = yield* read(modelKey);
        expect(Redacted.value(secret)).toBe("sk-second");
      }),
    ),
  );

  it.effect("reports a secret the vault doesn't hold as not found", () =>
    inPodWithWorkloadIdentity(() =>
      Effect.gen(function* readMissing() {
        const failed = yield* Effect.flip(read(modelKey));
        expect(failed).toStrictEqual({ _tag: "SecretNotFound", name: "model-api-key" });
      }),
    ),
  );
});
