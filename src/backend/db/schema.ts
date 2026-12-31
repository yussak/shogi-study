import { check, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

export const developmentOwner = "00000000-0000-4000-8000-000000000001"

export const users = pgTable("users", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const savedPositions = pgTable("saved_positions", {
  id: uuid().primaryKey().defaultRandom(),
  ownerId: uuid("owner_id").notNull().references(() => users.id),
  name: text().notNull(),
  sfen: text().notNull(),
  legacyDate: text("legacy_date"),
  side: text({ enum: ["b", "w"] }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [
  check("valid_side", sql`${table.side} in ('b', 'w')`),
  index("saved_positions_owner_idx").on(table.ownerId),
])
