import { Layer } from "effect";
import { SecretClient } from "@azure/keyvault-secrets";
import type { SecretClientOptions } from "@azure/keyvault-secrets";
import { SecretStore } from "./port.ts";
import { WorkloadIdentityCredential } from "@azure/identity";
import { fetchedFrom } from "./held.ts";
import { isRestError } from "@azure/core-rest-pipeline";

interface KeyVault {
  readonly httpClient?: Readonly<NonNullable<SecretClientOptions["httpClient"]>>;
  readonly vaultUrl: string;
}

const notFound = 404;

const fetched = fetchedFrom((cause) => isRestError(cause) && cause.statusCode === notFound);

const keyVault = ({ httpClient, vaultUrl }: KeyVault): Layer.Layer<SecretStore> =>
  Layer.sync(SecretStore, () => {
    const transport = httpClient === undefined ? {} : { httpClient };
    const client = new SecretClient(vaultUrl, new WorkloadIdentityCredential(transport), transport);
    return {
      get: (name) =>
        fetched(name, async () => {
          const { value } = await client.getSecret(name);
          return value;
        }),
    };
  });

export { keyVault };
