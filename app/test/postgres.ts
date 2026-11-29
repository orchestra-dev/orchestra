import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { Context, Effect, Layer, Redacted, Schedule, Schema } from "effect";
import { NodeServices } from "@effect/platform-node";
import { PgClient } from "@effect/sql-pg";
import { makeWithDefaults } from "drizzle-orm/effect-postgres";
import { project } from "@orchestra/app/storage/tables";

type Spawner = ChildProcessSpawner.ChildProcessSpawner;

const projectId = "019ad000-0000-7000-8000-000000000001";

const settings = [
  "shared_preload_libraries=auto_explain",
  "auto_explain.log_min_duration=0",
  "auto_explain.log_analyze=on",
  "auto_explain.log_timing=off",
  "auto_explain.log_format=json",
].flatMap((setting) => ["-c", setting]);

const appDirectory = new URL("..", import.meta.url).pathname;

const output = (args: ReadonlyArray<string>): Effect.Effect<string, never, Spawner> =>
  Effect.gen(function* runDocker() {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const command = ChildProcess.make("docker", args);
    return yield* spawner.string(command, { includeStderr: true });
  }).pipe(Effect.orDie);

const succeeds = (
  command: string,
  args: ReadonlyArray<string>,
): Effect.Effect<boolean, never, Spawner> =>
  Effect.gen(function* runToExit() {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const code = yield* spawner.exitCode(ChildProcess.make(command, args, { cwd: appDirectory }));
    return code === ChildProcessSpawner.ExitCode(0);
  }).pipe(Effect.orDie);

const container = Effect.acquireRelease(
  Effect.map(
    output([
      "run",
      "--detach",
      "--publish=127.0.0.1::5432",
      "--env=POSTGRES_HOST_AUTH_METHOD=trust",
      "postgres:18.7",
      ...settings,
    ]),
    (id) => id.trim(),
  ),
  (id) => Effect.ignore(output(["rm", "--force", "--volumes", id])),
);

const ready = (id: string): Effect.Effect<void, never, Spawner> =>
  succeeds("docker", ["exec", id, "pg_isready", "--host=127.0.0.1", "--username=postgres"]).pipe(
    Effect.filterOrFail((isReady) => isReady),
    Effect.retry({ schedule: Schedule.spaced("200 millis"), times: 150 }),
    Effect.orDie,
  );

const pushSchema = (url: string): Effect.Effect<void, never, Spawner> =>
  succeeds("npx", [
    "--no-install",
    "drizzle-kit",
    "push",
    "--dialect=postgresql",
    "--schema=src/storage/tables.ts",
    `--url=${url}`,
    "--force",
  ]).pipe(
    Effect.filterOrFail((pushed) => pushed),
    Effect.orDie,
  );

interface PlanNode {
  readonly "Actual Rows": number;
  readonly "Index Name"?: string;
  readonly "Node Type": string;
  readonly Plans?: ReadonlyArray<PlanNode>;
}

const childPlans = Schema.Array(Schema.suspend((): Schema.Codec<PlanNode> => PlanNode));

const PlanNode: Schema.Codec<PlanNode> = Schema.Struct({
  "Actual Rows": Schema.Number,
  "Index Name": Schema.optionalKey(Schema.String),
  "Node Type": Schema.String,
  Plans: Schema.optionalKey(childPlans),
});

const Explained = Schema.Array(Schema.fromJsonString(Schema.Struct({ Plan: PlanNode })));

interface PlannedNode {
  readonly index: string | undefined;
  readonly node: string;
  readonly rows: number;
}

type Plan = ReadonlyArray<PlannedNode>;

const flatten = (node: PlanNode): Plan => [
  { index: node["Index Name"], node: node["Node Type"], rows: node["Actual Rows"] },
  ...(node.Plans ?? []).flatMap((child) => flatten(child)),
];

const planHeader = "plan:\n";

const plansIn = (log: string): ReadonlyArray<string> =>
  log
    .split(/\n(?=\S)/u)
    .filter((entry) => entry.includes(planHeader))
    .map((entry) => entry.slice(entry.indexOf(planHeader) + planHeader.length));

class Postgres extends Context.Service<
  Postgres,
  {
    readonly logged: Effect.Effect<number>;
    readonly plansSince: (offset: number) => Effect.Effect<ReadonlyArray<Plan>>;
    readonly project: string;
  }
>()("orchestra/test/Postgres") {}

const plansSince = (
  id: string,
  offset: number,
): Effect.Effect<ReadonlyArray<Plan>, never, Spawner> =>
  Effect.gen(function* explainedPlans() {
    const plans = yield* output(["logs", id]).pipe(
      Effect.map((log) => plansIn(log.slice(offset))),
      Effect.filterOrFail((found) => found.length > 0),
      Effect.retry({ schedule: Schedule.spaced("50 millis"), times: 40 }),
      Effect.orDie,
    );
    const explained = yield* Effect.orDie(Schema.decodeUnknownEffect(Explained)(plans));
    return explained.map(({ Plan }) => flatten(Plan));
  });

const databaseUrl = (id: string): Effect.Effect<string, never, Spawner> =>
  Effect.gen(function* migratedDatabase() {
    yield* ready(id);
    const address = yield* Effect.map(output(["port", id, "5432/tcp"]), (port) => port.trim());
    const url = `postgres://postgres@${address}/postgres`;
    yield* pushSchema(url);
    return url;
  });

const start = Effect.gen(function* startPostgres() {
  const id = yield* container;
  const url = yield* databaseUrl(id);
  const client = Layer.orDie(PgClient.layer({ url: Redacted.make(url) }));
  yield* Effect.gen(function* seedProject() {
    const db = yield* makeWithDefaults();
    yield* db.insert(project).values({ id: projectId, name: "test" });
  }).pipe(Effect.provide(client), Effect.orDie);
  const provided = Effect.provideContext(yield* Effect.context<Spawner>());
  const logged = provided(Effect.map(output(["logs", id]), (log) => log.length));
  const postgresService = Layer.succeed(Postgres, {
    logged,
    plansSince: (offset) => provided(plansSince(id, offset)),
    project: projectId,
  });
  return Layer.merge(client, postgresService);
});

const postgres = Layer.unwrap(start).pipe(Layer.provide(NodeServices.layer));

export { Postgres, postgres };
