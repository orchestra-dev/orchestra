import type { DeployTrust } from "./organisation.ts";
import { Schema } from "effect";

const Deploys = Schema.Struct({
  environments: Schema.NonEmptyArray(Schema.NonEmptyString),
  repository: Schema.String.check(Schema.isPattern(/^[\w.-]+\/[\w.-]+$/u)),
});

type Deploys = typeof Deploys.Type;

const decodeDeploys = Schema.decodeUnknownSync(Deploys);

const githubTrust = ({ environments, repository }: Deploys): DeployTrust => ({
  issuer: "https://token.actions.githubusercontent.com",
  subjects: Object.fromEntries(
    environments.map((environment) => [
      environment,
      `repo:${repository}:environment:${environment}`,
    ]),
  ),
});

export { decodeDeploys, githubTrust };
