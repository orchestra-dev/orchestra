import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { Effect, Stream } from "effect";

interface Ran {
  readonly code: number;
  readonly stderr: string;
  readonly stdout: string;
}

const run = (
  command: string,
  args: ReadonlyArray<string>,
  cwd: string,
): Effect.Effect<Ran, never, ChildProcessSpawner.ChildProcessSpawner> =>
  Effect.scoped(
    Effect.gen(function* runCommand() {
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
      const handle = yield* spawner.spawn(ChildProcess.make(command, args, { cwd }));
      const [stdout, stderr, code] = yield* Effect.all(
        [
          handle.stdout.pipe(Stream.decodeText, Stream.mkString),
          handle.stderr.pipe(Stream.decodeText, Stream.mkString),
          handle.exitCode,
        ],
        { concurrency: "unbounded" },
      );
      return { code, stderr, stdout };
    }),
  ).pipe(Effect.orDie);

export { run };
export type { Ran };
