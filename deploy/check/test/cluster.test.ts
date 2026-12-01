import { Effect, FileSystem, Schema } from "effect";
import type { Environment, Spawner } from "./command.ts";
import { describe, expect, it } from "@effect/vitest";
import { NodeServices } from "@effect/platform-node";
import type { Scope } from "effect";
import { TestClock } from "effect/testing";
import { output } from "./command.ts";

type Cluster = Scope.Scope | Spawner;

const cluster = "orchestra-check";
const registry = `${cluster}-registry`;
const namespace = "orchestra";
const api = `http://orchestra-api.${namespace}.svc/`;
const k3s =
  "docker.io/rancher/k3s:v1.37.2-k3s1@sha256:21ea6e0fac4e3930c2ce8aa40ddd41a8b18cb3e9a0222c030dc005e7e88c4332";
const timeout = 900_000;

const RepoDigests = Schema.fromJsonString(Schema.Tuple([Schema.String]));

const published = (container: string, port: string): Effect.Effect<string, never, Spawner> =>
  Effect.map(output("docker", ["port", container, port]), (address) => address.trim());

const createCluster: Effect.Effect<string, never, Cluster> = Effect.acquireRelease(
  Effect.gen(function* create() {
    yield* output("k3d", [
      "cluster",
      "create",
      cluster,
      `--image=${k3s}`,
      "--no-lb",
      "--wait",
      "--api-port=127.0.0.1:0",
      `--registry-create=${registry}:127.0.0.1:0`,
      "--k3s-arg=--disable=traefik,metrics-server@server:*",
      "--kubeconfig-update-default=false",
    ]);
    const server = yield* published(`k3d-${cluster}-server-0`, "6443/tcp");
    const kubeconfig = yield* output("k3d", ["kubeconfig", "get", cluster]);
    return kubeconfig.replace("https://127.0.0.1:0", `https://${server}`);
  }),
  () => Effect.ignore(output("k3d", ["cluster", "delete", cluster])),
);

const pushCheckImage: Effect.Effect<string, never, Cluster> = Effect.gen(function* push() {
  const pushed = `${yield* published(registry, "5000/tcp")}/orchestra/check:test`;
  yield* Effect.acquireRelease(
    output("docker", ["build", "-q", "-t", pushed, "-f", "deploy/check/Dockerfile", "."]),
    () => Effect.ignore(output("docker", ["image", "rm", "--force", pushed])),
  );
  yield* output("docker", ["push", "-q", pushed]);
  const inspected = yield* output("docker", ["inspect", "--format={{json .RepoDigests}}", pushed]);
  const [repoDigest] = yield* Effect.orDie(Schema.decodeUnknownEffect(RepoDigests)(inspected));
  return repoDigest.slice(repoDigest.indexOf("@") + 1);
});

const install = (kube: Environment, values: string): Effect.Effect<void, never, Spawner> =>
  Effect.gen(function* installChart() {
    yield* output("kubectl", ["create", "namespace", namespace], kube);
    yield* output(
      "kubectl",
      ["-n", namespace, "create", "secret", "generic", "orchestra-secrets"],
      kube,
    );
    yield* output(
      "helm",
      [
        "install",
        "orchestra",
        "deploy/chart",
        `--namespace=${namespace}`,
        "--wait",
        "--timeout=5m",
        "--values=deploy/chart/values-k3s.yaml",
        `--values=${values}`,
      ],
      kube,
    );
  });

const installed: Effect.Effect<Environment, never, Cluster | FileSystem.FileSystem> = Effect.gen(
  function* clusterWithTheChart() {
    const files = yield* FileSystem.FileSystem;
    const directory = yield* files.makeTempDirectoryScoped({ prefix: "orchestra-check-" });
    const kube = { KUBECONFIG: `${directory}/kubeconfig` };
    yield* files.writeFileString(kube.KUBECONFIG, yield* createCluster);
    const check = { digest: yield* pushCheckImage, repository: `${registry}:5000/orchestra/check` };
    const values = `${directory}/check.json`;
    yield* files.writeFileString(values, JSON.stringify({ images: { check } }));
    yield* install(kube, values);
    return kube;
  },
).pipe(Effect.orDie);

const kubectl = (
  kube: Environment,
  ...args: ReadonlyArray<string>
): Effect.Effect<string, never, Spawner> =>
  output("kubectl", [`--namespace=${namespace}`, ...args], kube);

const outsider = (kube: Environment): Effect.Effect<string, never, Spawner> =>
  Effect.gen(function* runOutsider() {
    const image = yield* kubectl(
      kube,
      "get",
      "job/orchestra-check",
      "--output=jsonpath={.spec.template.spec.containers[0].image}",
    );
    yield* kubectl(
      kube,
      "run",
      "outsider",
      `--image=${image}`,
      "--restart=Never",
      `--env=ORCHESTRA_API_URL=${api}`,
      "--env=ORCHESTRA_CHECK_DEADLINE=10 seconds",
    );
    yield* kubectl(
      kube,
      "wait",
      "pod/outsider",
      "--for=jsonpath={.status.phase}=Failed",
      "--timeout=2m",
    );
    return yield* kubectl(kube, "logs", "pod/outsider");
  });

describe("the check job", () => {
  it.effect(
    "passes against a local cluster with the chart installed, where a pod the network policies don't name can't reach the API",
    () =>
      TestClock.withLive(
        Effect.gen(function* checkTheCluster() {
          const kube = yield* installed;
          const tested = yield* output(
            "helm",
            ["test", "orchestra", `--namespace=${namespace}`],
            kube,
          );
          const logs = yield* kubectl(kube, "logs", "job/orchestra-check");
          expect([tested, logs, yield* outsider(kube)]).toStrictEqual([
            expect.stringMatching(/^Phase:\s+Succeeded$/mu),
            expect.stringContaining(`The API at ${api} is healthy`),
            expect.stringContaining(
              `The API at ${api} isn't healthy yet: HttpClientError: Transport error`,
            ),
          ]);
        }),
      ).pipe(Effect.provide(NodeServices.layer)),
    { tags: ["slow"], timeout },
  );
});
