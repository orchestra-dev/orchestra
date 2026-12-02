import { bigint, pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core";

const projection = pgTable("projection", {
  name: text("name").primaryKey(),
});

const projectionPosition = pgTable(
  "projection_position",
  {
    position: bigint("position", { mode: "number" }).notNull(),
    projection: text("projection")
      .notNull()
      .references(() => projection.name),
    streamId: uuid("stream_id").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.projection, table.streamId], name: "projection_position_stream" }),
  ],
);

const reviewInbox = pgTable(
  "review_inbox",
  {
    position: bigint("position", { mode: "number" }).notNull(),
    visitId: uuid("visit_id").notNull(),
    visitStreamId: uuid("visit_stream_id").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.visitStreamId, table.visitId], name: "review_inbox_visit" }),
  ],
);

export { projection, projectionPosition, reviewInbox };
