import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { Effect, Stream } from "effect";

type Spawner = ChildProcessSpawner.ChildProcessSpawner;

type Environment = Readonly<Record<string, string>>;

const root = new URL("../../..", import.meta.url).pathname;

const succeeded = ({
  args,
  command,
  env,
}: {
  readonly args: ReadonlyArray<string>;
  readonly command: string;
  readonly env: Environment;
}): Effect.Effect<string, unknown, Spawner> =>
  Effect.scoped(
    Effect.gen(function* runToSuccess() {
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
      const handle = yield* spawner.spawn(
        ChildProcess.make(command, args, { cwd: root, env, extendEnv: true }),
      );
      const [stdout, stderr, code] = yield* Effect.all(
        [
          handle.stdout.pipe(Stream.decodeText, Stream.mkString),
          handle.stderr.pipe(Stream.decodeText, Stream.mkString),
          handle.exitCode,
        ],
        { concurrency: "unbounded" },
      );
      if (code !== ChildProcessSpawner.ExitCode(0)) {
        return yield* Effect.fail(`${command} ${args.join(" ")} exited ${code}: ${stderr}`);
      }
      return stdout;
    }),
  );

const output = (
  command: string,
  args: ReadonlyArray<string>,
  env: Environment = {},
): Effect.Effect<string, never, Spawner> => Effect.orDie(succeeded({ args, command, env }));

export { output };
export type { Environment, Spawner };
