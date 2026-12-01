import {
  bigint,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

const emptyStream = 0;

const project = pgTable("project", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
});

const stream = pgTable(
  "stream",
  {
    id: uuid("id").primaryKey(),
    lastPosition: bigint("last_position", { mode: "number" }).notNull().default(emptyStream),
    name: text("name").notNull(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => project.id),
  },
  (table) => [unique("stream_project_name").on(table.projectId, table.name)],
);

const record = pgTable(
  "record",
  {
    id: uuid("id").notNull(),
    position: bigint("position", { mode: "number" }).notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull(),
    stateKey: text("state_key"),
    streamId: uuid("stream_id")
      .notNull()
      .references(() => stream.id),
    typeId: uuid("type_id").notNull(),
    typeStreamId: uuid("type_stream_id").notNull(),
    value: jsonb("value").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.streamId, table.id], name: "record_address" }),
    unique("record_position").on(table.streamId, table.position),
    foreignKey({
      columns: [table.typeStreamId, table.typeId],
      foreignColumns: [table.streamId, table.id],
      name: "record_type",
    }),
    index("record_state_key").on(
      table.streamId,
      table.stateKey,
      table.position.desc().nullsFirst(),
    ),
  ],
);

const reference = pgTable(
  "reference",
  {
    ordinal: integer("ordinal").notNull(),
    recordId: uuid("record_id").notNull(),
    role: text("role").notNull(),
    streamId: uuid("stream_id").notNull(),
    targetId: uuid("target_id").notNull(),
    targetStreamId: uuid("target_stream_id").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.streamId, table.recordId, table.role, table.ordinal],
      name: "reference_slot",
    }),
    index("reference_target").on(table.targetStreamId, table.targetId, table.role),
    foreignKey({
      columns: [table.streamId, table.recordId],
      foreignColumns: [record.streamId, record.id],
      name: "reference_source",
    }),
    foreignKey({
      columns: [table.targetStreamId, table.targetId],
      foreignColumns: [record.streamId, record.id],
      name: "reference_target_record",
    }),
  ],
);

const reservation = pgTable(
  "reservation",
  {
    namespace: text("namespace").notNull(),
    recordId: uuid("record_id").notNull(),
    streamId: uuid("stream_id").notNull(),
    value: text("value").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.streamId, table.namespace, table.value],
      name: "reservation_scoped_value",
    }),
    foreignKey({
      columns: [table.streamId, table.recordId],
      foreignColumns: [record.streamId, record.id],
      name: "reservation_holder",
    }),
  ],
);

export { project, record, reference, reservation, stream };
