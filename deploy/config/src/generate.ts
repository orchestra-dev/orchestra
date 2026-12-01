import { Effect, FileSystem } from "effect";
import { NodeRuntime, NodeServices } from "@effect/platform-node";
import { schemaFile, valuesSchema } from "./schema.ts";

const written = Effect.gen(function* writeSchema() {
  const files = yield* FileSystem.FileSystem;
  yield* files.writeFileString(schemaFile, valuesSchema());
});

NodeRuntime.runMain(Effect.provide(written, NodeServices.layer));
