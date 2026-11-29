import { Effect, FileSystem } from "effect";
import { describe, expect, it } from "@effect/vitest";
import { schemaFile, valuesSchema } from "@orchestra/config/schema";
import { NodeServices } from "@effect/platform-node";

describe(valuesSchema, () => {
  it.effect(
    "is the chart's committed values.schema.json, so the chart checks the deployment configuration's type",
    () =>
      Effect.gen(function* committedSchema() {
        const files = yield* FileSystem.FileSystem;
        expect(yield* files.readFileString(schemaFile)).toBe(valuesSchema());
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "is a Draft-07 document that refuses keys the deployment configuration doesn't name",
    () =>
      Effect.sync(() => {
        expect(JSON.parse(valuesSchema())).toMatchObject({
          $schema: "http://json-schema.org/draft-07/schema#",
          additionalProperties: false,
        });
      }),
  );
});
