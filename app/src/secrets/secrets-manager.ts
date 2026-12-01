import { Effect, Layer } from "effect";
import {
  GetSecretValueCommand,
  ResourceNotFoundException,
  SecretsManagerClient,
} from "@aws-sdk/client-secrets-manager";
import { SecretStore } from "./port.ts";
import { fetchedFrom } from "./held.ts";

type Client = Readonly<Pick<SecretsManagerClient, "destroy" | "send">>;

const fetched = fetchedFrom((cause) => cause instanceof ResourceNotFoundException);

const clientFromThePodsEnvironment = Effect.acquireRelease(
  Effect.sync(() => new SecretsManagerClient({})),
  (client: Client) =>
    Effect.sync(() => {
      client.destroy();
    }),
);

const secretsManager: Layer.Layer<SecretStore> = Layer.effect(
  SecretStore,
  Effect.gen(function* readEachUseFromSecretsManager() {
    const client = yield* clientFromThePodsEnvironment;
    return {
      get: (name) =>
        fetched(name, async () => {
          const { SecretString: value } = await client.send(
            new GetSecretValueCommand({ SecretId: name }),
          );
          return value;
        }),
    };
  }),
);

export { secretsManager };
