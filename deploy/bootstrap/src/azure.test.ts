import type { Output, runtime as mocks } from "@pulumi/pulumi";
import { describe, expect, it } from "@effect/vitest";
import { isSecret, runtime } from "@pulumi/pulumi";
import type { DeployTrust } from "./organisation.ts";
import { bootstrapAzure } from "./azure.ts";

interface Registered {
  readonly inputs: unknown;
  readonly name: string;
  readonly type: string;
}

interface Applied {
  readonly calls: ReadonlyArray<string>;
  readonly registered: ReadonlyArray<Registered>;
  readonly secret: boolean;
  readonly variables: Readonly<Record<string, string>>;
}

const trust = {
  issuer: "https://token.actions.githubusercontent.com",
  subjects: {
    acme: "repo:JimLundin/orchestra:environment:acme",
    pilot: "repo:JimLundin/orchestra:environment:pilot",
  },
} as const satisfies DeployTrust;

const identity = { clientId: "deploy-client", principalId: "deploy-principal" } as const;

const variables = {
  AZURE_CLIENT_ID: identity.clientId,
  AZURE_SUBSCRIPTION_ID: "bootstrap-subscription",
  AZURE_TENANT_ID: "organisation-tenant",
  PULUMI_BACKEND_URL: "azblob://stacks?storage_account=state",
  PULUMI_SECRETS_PROVIDER: "azurekeyvault://secrets.vault.azure.net/keys/stack-secrets",
} as const;

const managementGroup = "/providers/Microsoft.Management/managementGroups/orchestra";

interface Credential {
  readonly inputs: {
    readonly audiences: ReadonlyArray<string>;
    readonly issuer: string;
    readonly subject: string;
  };
}

interface Grant {
  readonly inputs: {
    readonly principalId: string;
    readonly roleDefinitionId: string;
    readonly scope: string;
  };
}

const credential = (subject: string): Credential => ({
  inputs: { audiences: ["api://AzureADTokenExchange"], issuer: trust.issuer, subject },
});

const granted = (role: string, scope: string): Grant => ({
  inputs: {
    principalId: identity.principalId,
    roleDefinitionId: `/providers/Microsoft.Authorization/roleDefinitions/${role}`,
    scope,
  },
});

const resolved = async <Value>(output: Readonly<Output<Value>>): Promise<Value> => {
  const { promise, resolve } = Promise.withResolvers<Value>();
  output.apply(resolve);
  return promise;
};

const apply = async (): Promise<Applied> => {
  let calls: ReadonlyArray<string> = [];
  let registered: ReadonlyArray<Registered> = [];
  await runtime.setMocks({
    call: ({ token }: Readonly<Pick<mocks.MockCallArgs, "token">>) => {
      calls = [...calls, token];
      return {
        subscriptionId: variables.AZURE_SUBSCRIPTION_ID,
        tenantId: variables.AZURE_TENANT_ID,
      };
    },
    newResource: ({
      inputs,
      name,
      type,
    }: Readonly<Pick<mocks.MockResourceArgs, "inputs" | "name" | "type">>) => {
      registered = [...registered, { inputs, name, type }];
      const outputs = type === "azure-native:managedidentity:UserAssignedIdentity" ? identity : {};
      return { id: `${name}-id`, state: { ...inputs, name, ...outputs } };
    },
  });
  const bootstrapped = bootstrapAzure(trust, { managementGroup: "orchestra" });
  const values = await resolved<Readonly<Record<string, string>>>(bootstrapped.variables);
  const secret = await isSecret(bootstrapped.variables);
  await runtime.disconnect();
  return { calls, registered, secret, variables: values };
};

const ofType = (registered: ReadonlyArray<Registered>, type: string): ReadonlyArray<Registered> =>
  registered
    .filter((resource) => resource.type === `azure-native:${type}`)
    .toSorted((left, right) => left.name.localeCompare(right.name));

const applied = async (type: string): Promise<ReadonlyArray<Registered>> => {
  const { registered } = await apply();
  return ofType(registered, type);
};

describe(bootstrapAzure, () => {
  it("trusts GitHub's OIDC issuer only for the protected environments", async () => {
    expect.hasAssertions();
    await expect(applied("managedidentity:FederatedIdentityCredential")).resolves.toMatchObject([
      credential(trust.subjects.acme),
      credential(trust.subjects.pilot),
    ]);
  });

  it("grants the deploy identity its roles at the management group and nothing wider", async () => {
    expect.hasAssertions();
    await expect(applied("authorization:RoleAssignment")).resolves.toMatchObject([
      granted("f58310d9-a9f6-439a-9e8d-f62e7b41a168", managementGroup),
      granted("b24988ac-6180-42a0-ab88-20f7382dd24c", managementGroup),
      granted("12338af0-0e69-4776-bea7-57ae8d297424", "stack-secrets-id"),
      granted("ba92f5b4-2d11-453d-a403-e96b0029c9fe", "stacks-id"),
    ]);
  });

  it("keeps Pulumi state where only Entra ID reaches it, and encrypts its secrets with a key", async () => {
    expect.hasAssertions();
    const { registered } = await apply();
    expect(
      ["storage:StorageAccount", "storage:BlobContainer", "keyvault:Vault", "keyvault:Key"].map(
        (type) => ofType(registered, type),
      ),
    ).toMatchObject([
      [{ inputs: { allowBlobPublicAccess: false, allowSharedKeyAccess: false } }],
      [{ inputs: { publicAccess: "None" } }],
      [{ inputs: { properties: { enableRbacAuthorization: true } } }],
      [{ inputs: { properties: { keyOps: ["encrypt", "decrypt"] } } }],
    ]);
  });

  it("writes no secret: it reads no key and outputs only the deploy workflow's variables", async () => {
    expect.hasAssertions();
    const { calls, registered, secret, variables: written } = await apply();
    expect([
      secret,
      calls,
      registered.every(({ type }) => type.startsWith("azure-native:")),
      written,
    ]).toStrictEqual([false, ["azure-native:authorization:getClientConfig"], true, variables]);
  });
});
