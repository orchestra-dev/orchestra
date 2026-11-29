import type { Bootstrapped, DeployTrust } from "./organisation.ts";
import type { Input, Resource } from "@pulumi/pulumi";
import { all, interpolate } from "@pulumi/pulumi";
import { authorization, keyvault, managedidentity, resources, storage } from "@pulumi/azure-native";

interface AzureOrganisation {
  readonly managementGroup: string;
}

type Reference = Readonly<Input<string>>;

const roles = {
  contributor: "b24988ac-6180-42a0-ab88-20f7382dd24c",
  keyVaultCryptoUser: "12338af0-0e69-4776-bea7-57ae8d297424",
  roleBasedAccessControlAdministrator: "f58310d9-a9f6-439a-9e8d-f62e7b41a168",
  storageBlobDataContributor: "ba92f5b4-2d11-453d-a403-e96b0029c9fe",
} as const;

interface Grant {
  readonly principalId: Reference;
  readonly role: keyof typeof roles;
  readonly scope: Reference;
}

interface DeployScopes {
  readonly managementGroup: string;
  readonly secrets: Reference;
  readonly state: Reference;
}

const grant = (name: string, { principalId, role, scope }: Grant): authorization.RoleAssignment =>
  new authorization.RoleAssignment(name, {
    principalId,
    principalType: authorization.PrincipalType.ServicePrincipal,
    roleDefinitionId: `/providers/Microsoft.Authorization/roleDefinitions/${roles[role]}`,
    scope,
  });

const grantDeployRoles = (
  principalId: Reference,
  { managementGroup, secrets, state }: DeployScopes,
): void => {
  const scope = `/providers/Microsoft.Management/managementGroups/${managementGroup}`;
  grant("deploy-contributor", { principalId, role: "contributor", scope });
  grant("deploy-access", { principalId, role: "roleBasedAccessControlAdministrator", scope });
  grant("deploy-state", { principalId, role: "storageBlobDataContributor", scope: state });
  grant("deploy-secrets", { principalId, role: "keyVaultCryptoUser", scope: secrets });
};

const deployIdentity = (
  group: Reference,
  { issuer, subjects }: DeployTrust,
): managedidentity.UserAssignedIdentity => {
  const identity = new managedidentity.UserAssignedIdentity("deploy", {
    resourceGroupName: group,
  });
  let previous: Resource = identity;
  for (const [environment, subject] of Object.entries(subjects)) {
    previous = new managedidentity.FederatedIdentityCredential(
      `github-${environment}`,
      {
        audiences: ["api://AzureADTokenExchange"],
        issuer,
        resourceGroupName: group,
        resourceName: identity.name,
        subject,
      },
      { dependsOn: previous },
    );
  }
  return identity;
};

interface StateStore {
  readonly account: storage.StorageAccount;
  readonly container: storage.BlobContainer;
}

interface SecretsKey {
  readonly key: keyvault.Key;
  readonly vault: keyvault.Vault;
}

const stateStore = (group: Reference): StateStore => {
  const account = new storage.StorageAccount("state", {
    allowBlobPublicAccess: false,
    allowSharedKeyAccess: false,
    kind: storage.Kind.StorageV2,
    minimumTlsVersion: storage.MinimumTlsVersion.TLS1_2,
    resourceGroupName: group,
    sku: { name: storage.SkuName.Standard_ZRS },
  });
  const service = new storage.BlobServiceProperties("state", {
    accountName: account.name,
    blobServicesName: "default",
    deleteRetentionPolicy: { days: 30, enabled: true },
    isVersioningEnabled: true,
    resourceGroupName: group,
  });
  const container = new storage.BlobContainer(
    "stacks",
    {
      accountName: account.name,
      publicAccess: storage.PublicAccess.None,
      resourceGroupName: group,
    },
    { dependsOn: [service] },
  );
  return { account, container };
};

const secretsKey = (group: Reference, tenantId: Reference): SecretsKey => {
  const vault = new keyvault.Vault("secrets", {
    properties: {
      enablePurgeProtection: true,
      enableRbacAuthorization: true,
      sku: { family: keyvault.SkuFamily.A, name: keyvault.SkuName.Standard },
      tenantId,
    },
    resourceGroupName: group,
  });
  const key = new keyvault.Key("stack-secrets", {
    properties: {
      keyOps: [keyvault.JsonWebKeyOperation.Encrypt, keyvault.JsonWebKeyOperation.Decrypt],
      keySize: 4096,
      kty: keyvault.JsonWebKeyType.RSA,
    },
    resourceGroupName: group,
    vaultName: vault.name,
  });
  return { key, vault };
};

const bootstrapAzure = (
  trust: DeployTrust,
  { managementGroup }: AzureOrganisation,
): Bootstrapped => {
  const client = authorization.getClientConfigOutput();
  const { name: group } = new resources.ResourceGroup("bootstrap");
  const identity = deployIdentity(group, trust);
  const { account, container } = stateStore(group);
  const { key, vault } = secretsKey(group, client.tenantId);
  grantDeployRoles(identity.principalId, { managementGroup, secrets: key.id, state: container.id });
  return {
    variables: all({
      AZURE_CLIENT_ID: identity.clientId,
      AZURE_SUBSCRIPTION_ID: client.subscriptionId,
      AZURE_TENANT_ID: client.tenantId,
      PULUMI_BACKEND_URL: interpolate`azblob://${container.name}?storage_account=${account.name}`,
      PULUMI_SECRETS_PROVIDER: interpolate`azurekeyvault://${vault.name}.vault.azure.net/keys/${key.name}`,
    }),
  };
};

export { bootstrapAzure };
