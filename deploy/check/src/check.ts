import { Config, Duration, Effect, Schedule } from "effect";
import { HttpClient } from "effect/http";

type Client = HttpClient.HttpClient;

const defaultDeadline = Duration.fromInputUnsafe("1 minute");

const answersHealthy = (url: string): Effect.Effect<void, unknown, Client> =>
  Effect.gen(function* getHealth() {
    const client = HttpClient.filterStatusOk(yield* HttpClient.HttpClient);
    yield* Effect.timeout(client.get(url), "2 seconds");
  });

const retriedFor = (millis: number): Schedule.Schedule<unknown> =>
  Schedule.upTo(Schedule.spaced("500 millis"), { duration: Duration.millis(millis) });

const healthy = (url: string, deadlineMillis: number): Effect.Effect<void, unknown, Client> =>
  answersHealthy(url).pipe(
    Effect.tapError((failure: unknown) =>
      Effect.logWarning(`The API at ${url} isn't healthy yet: ${String(failure)}`),
    ),
    Effect.retry(retriedFor(deadlineMillis)),
  );

const check: Effect.Effect<void, unknown, Client> = Effect.gen(function* checkEnvironment() {
  const api = yield* Config.URL("ORCHESTRA_API_URL");
  const deadline = yield* Config.Duration("ORCHESTRA_CHECK_DEADLINE").pipe(
    Config.withDefault(defaultDeadline),
  );
  yield* healthy(api.href, Duration.toMillis(deadline));
  yield* Effect.log(`The API at ${api.href} is healthy`);
});

export { check };
