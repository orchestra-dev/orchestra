import { JsonSchema, Schema } from "effect";
import { Values } from "./values.ts";

const indent = 2;

const schemaFile = new URL("../../chart/values.schema.json", import.meta.url).pathname;

const valuesSchema = (): string => {
  const { definitions, schema } = JsonSchema.toDocumentDraft07(
    Schema.toJsonSchemaDocument(Values, { onExcessProperty: "error" }),
  );
  const document = { $schema: JsonSchema.META_SCHEMA_URI_DRAFT_07, ...schema, definitions };
  return `${JSON.stringify(document, undefined, indent)}\n`;
};

export { schemaFile, valuesSchema };
