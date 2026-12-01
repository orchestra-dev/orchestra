import { describe, expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { NodeServices } from "@effect/platform-node";
import type { Ran } from "./command.ts";
import { run } from "./command.ts";

const chart = new URL("../../chart", import.meta.url).pathname;
const fixtures = new URL("fixtures", import.meta.url).pathname;
const targets = ["aks", "eks", "k3s"] as const;

const helm = (...args: ReadonlyArray<string>): Effect.Effect<Ran> =>
  Effect.provide(run("helm", args, chart), NodeServices.layer);

const lint = (values: string): Effect.Effect<Ran> => helm("lint", ".", "--strict", "-f", values);

const render = (values: string): Effect.Effect<Ran> =>
  helm("template", "orchestra", ".", "-f", values);

const valuesFile = (target: string): string => `values-${target}.yaml`;

const passed = { code: 0, stderr: "" } as const;

const pinned = /@sha256:[\da-f]{64}"$/u;

const unpinned = (manifests: string): ReadonlyArray<string> =>
  (manifests.match(/^\s+image: .+$/gmu) ?? []).filter((image) => !pinned.test(image));

describe("the chart", () => {
  it.effect("lints and renders with each deployment target's values file", () =>
    Effect.gen(function* lintsAndRenders() {
      const linted = yield* Effect.forEach(targets, (target) => lint(valuesFile(target)));
      const rendered = yield* Effect.forEach(targets, (target) => render(valuesFile(target)));
      expect([linted, rendered]).toMatchObject([
        targets.map(() => ({
          ...passed,
          stdout: expect.stringContaining("1 chart(s) linted, 0 chart(s) failed"),
        })),
        targets.map(() => ({ ...passed, stdout: expect.stringContaining("kind: Deployment") })),
      ]);
    }),
  );

  it.effect("renders no Secret and pins every image by digest for each deployment target", () =>
    Effect.gen(function* rendersReferencesOnly() {
      const rendered = yield* Effect.forEach(targets, (target) => render(valuesFile(target)));
      expect(
        rendered.map(({ stdout }) => [
          /^kind: Secret$/mu.test(stdout),
          stdout.includes("image: "),
          unpinned(stdout),
        ]),
      ).toStrictEqual(targets.map(() => [false, true, []]));
    }),
  );

  it.effect("fails helm lint on a values file that names an image by tag", () =>
    Effect.gen(function* refusesATag() {
      expect(yield* lint(`${fixtures}/image-by-tag.yaml`)).toMatchObject({
        code: 1,
        stdout: expect.stringContaining("at '/images/api/digest': 'latest' does not match pattern"),
      });
    }),
  );

  it.effect("fails helm lint on a values file that carries a secret value", () =>
    Effect.gen(function* refusesASecretValue() {
      expect(yield* lint(`${fixtures}/secret-value.yaml`)).toMatchObject({
        code: 1,
        stdout: expect.stringContaining(
          "at '/configuration/secretStore/kubernetes': additional properties 'value' not allowed",
        ),
      });
    }),
  );
});
