import { decodeDeploys, githubTrust } from "./github.ts";
import { Config } from "@pulumi/pulumi";
import { bootstrapAzure } from "./azure.ts";

const config = new Config();

const trust = githubTrust(
  decodeDeploys({
    environments: config.requireObject("environments"),
    repository: config.require("repository"),
  }),
);

export const { variables } = bootstrapAzure(trust, {
  managementGroup: config.require("azureManagementGroup"),
});
