import { Schema } from "effect";

const Name = Schema.NonEmptyString;

const sha256 = /^sha256:[\da-f]{64}$/u;

const Image = Schema.Struct({
  digest: Schema.String.check(Schema.isPattern(sha256)).annotate({
    description: "The image's manifest digest, so the chart pins the image and never a tag",
  }),
  repository: Name,
});

const fewestReplicas = 1;
const Replicas = Schema.Int.check(Schema.isGreaterThanOrEqualTo(fewestReplicas));

const unprivilegedPorts = { maximum: 65_535, minimum: 1024 } as const;
const Port = Schema.Int.check(Schema.isBetween(unprivilegedPorts));

const Path = Schema.String.check(Schema.isPattern(/^\//u));

const Labels = Schema.Record(Schema.String, Schema.String);

const Kubernetes = Schema.Struct({
  secretName: Name.annotate({
    description: "An existing Secret in the release's namespace; the chart never holds its data",
  }),
});
const AzureKeyVault = Schema.Struct({ vaultUri: Name });
const AwsSecretsManager = Schema.Struct({ region: Name });

const stores = {
  awsSecretsManager: Schema.optionalKey(AwsSecretsManager),
  azureKeyVault: Schema.optionalKey(AzureKeyVault),
  kubernetes: Schema.optionalKey(Kubernetes),
} as const;

const SecretStore = Schema.Union([
  Schema.Struct({ ...stores, kubernetes: Kubernetes, provider: Schema.Literal("kubernetes") }),
  Schema.Struct({
    ...stores,
    azureKeyVault: AzureKeyVault,
    provider: Schema.Literal("azure-key-vault"),
  }),
  Schema.Struct({
    ...stores,
    awsSecretsManager: AwsSecretsManager,
    provider: Schema.Literal("aws-secrets-manager"),
  }),
]).annotate({
  description:
    "The provider's own settings are required; the others may stay, since Helm merges a target's values over the local defaults",
});

const DeploymentConfiguration = Schema.Struct({ secretStore: SecretStore });

const Api = Schema.Struct({ healthPath: Path, port: Port, replicas: Replicas });

const NetworkPolicy = Schema.Struct({
  ingressNamespace: Name.annotate({
    description: "The gateway's namespace, whose pods may reach the API",
  }),
});

const WorkloadIdentity = Schema.Struct({ podLabels: Labels, serviceAccountAnnotations: Labels });

const Values = Schema.Struct({
  api: Api,
  configuration: DeploymentConfiguration,
  images: Schema.Struct({ api: Image, check: Image, worker: Image }),
  networkPolicy: NetworkPolicy,
  worker: Schema.Struct({ replicas: Replicas }),
  workloadIdentity: WorkloadIdentity,
});

export { Values };
