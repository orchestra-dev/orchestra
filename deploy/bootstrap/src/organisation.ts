import type { Output } from "@pulumi/pulumi";

interface DeployTrust {
  readonly issuer: string;
  readonly subjects: Readonly<Record<string, string>>;
}

interface Bootstrapped {
  readonly variables: Output<Readonly<Record<string, string>>>;
}

export type { Bootstrapped, DeployTrust };
