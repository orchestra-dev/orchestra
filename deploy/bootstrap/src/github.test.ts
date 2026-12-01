import { decodeDeploys, githubTrust } from "./github.ts";
import { describe, expect, it } from "@effect/vitest";

describe(githubTrust, () => {
  it("trusts GitHub's OIDC issuer for each protected environment of the repository", () => {
    expect.hasAssertions();
    expect(
      githubTrust({ environments: ["pilot", "acme"], repository: "JimLundin/orchestra" }),
    ).toStrictEqual({
      issuer: "https://token.actions.githubusercontent.com",
      subjects: {
        acme: "repo:JimLundin/orchestra:environment:acme",
        pilot: "repo:JimLundin/orchestra:environment:pilot",
      },
    });
  });
});

describe(decodeDeploys, () => {
  it("reads the repository and its protected environments from the stack's configuration", () => {
    expect.hasAssertions();
    expect(
      decodeDeploys({ environments: ["pilot"], repository: "JimLundin/orchestra" }),
    ).toStrictEqual({ environments: ["pilot"], repository: "JimLundin/orchestra" });
  });

  it("refuses a configuration without a protected environment", () => {
    expect.hasAssertions();
    expect(() => decodeDeploys({ environments: [], repository: "JimLundin/orchestra" })).toThrow(
      /environments/u,
    );
  });

  it("refuses a repository that isn't named by its owner and name", () => {
    expect.hasAssertions();
    expect(() => decodeDeploys({ environments: ["pilot"], repository: "orchestra" })).toThrow(
      /repository/u,
    );
  });
});
