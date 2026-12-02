import { ConfigProvider, Effect, Exit, Layer, Ref } from "effect";
import { FetchHttpClient, HttpServer, HttpServerResponse } from "effect/http";
import { describe, expect, it } from "@effect/vitest";
import type { HttpClient } from "effect/http";
import { NodeHttpServer } from "@effect/platform-node";
import type { Scope } from "effect";
import { TestClock } from "effect/testing";
import { check } from "@orchestra/check";

type Environment = Readonly<Record<string, string>>;

const unanswered = 500;

const response = (
  statuses: ReadonlyArray<number>,
  count: number,
): HttpServerResponse.HttpServerResponse =>
  HttpServerResponse.empty({
    status: statuses[Math.min(count, statuses.length - 1)] ?? unanswered,
  });

const api = (
  statuses: ReadonlyArray<number>,
): Effect.Effect<string, never, HttpServer.HttpServer | Scope.Scope> =>
  Effect.gen(function* serveStatuses() {
    const answered = yield* Ref.make(0);
    const next = Ref.getAndUpdate(answered, (count) => count + 1);
    yield* HttpServer.serveEffect(Effect.map(next, (count) => response(statuses, count)));
    return yield* HttpServer.addressFormattedWith((address) =>
      Effect.succeed(`${address}/healthz`),
    );
  });

const configured = (environment: Environment): Layer.Layer<HttpClient.HttpClient> =>
  Layer.merge(
    FetchHttpClient.layer,
    ConfigProvider.layer(ConfigProvider.fromEnvRecord(environment)),
  );

const checked = (environment: Environment): Effect.Effect<boolean> => {
  const passed = check.pipe(Effect.provide(configured(environment)), Effect.exit);
  return TestClock.withLive(Effect.map(passed, Exit.isSuccess));
};

const checkedAgainst = (
  statuses: ReadonlyArray<number>,
  environment: Environment = {},
): Effect.Effect<boolean> =>
  api(statuses).pipe(
    Effect.flatMap((url) => checked({ ...environment, ORCHESTRA_API_URL: url })),
    Effect.scoped,
    Effect.provide(NodeHttpServer.layerTest),
    Effect.orDie,
  );

describe("the check", () => {
  it.effect("passes when the API answers healthy", () =>
    Effect.gen(function* answersHealthy() {
      expect(yield* checkedAgainst([200])).toBe(true);
    }),
  );

  it.effect("passes once the API answers healthy after it was unavailable", () =>
    Effect.gen(function* recovers() {
      expect(yield* checkedAgainst([503, 200])).toBe(true);
    }),
  );

  it.effect("fails when the API stays unhealthy past the deadline", () =>
    Effect.gen(function* staysUnhealthy() {
      expect(yield* checkedAgainst([503], { ORCHESTRA_CHECK_DEADLINE: "1 second" })).toBe(false);
    }),
  );

  it.effect("fails without the API's URL", () =>
    Effect.gen(function* unconfigured() {
      expect(yield* checked({})).toBe(false);
    }),
  );
});
