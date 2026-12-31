import { and, desc, eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/postgres-js"
import type postgres from "postgres"
import { savedPositions as positions } from "./schema.ts"

export type Entry = Pick<typeof positions.$inferInsert, "name" | "sfen" | "side" | "legacyDate"> & { id: string }

export function positionRepository(client: postgres.Sql, ownerId: string) {
  const db = drizzle(client)
  const owned = eq(positions.ownerId, ownerId)
  const matches = (id: string) => and(owned, eq(positions.id, id))
  return {
    list() {
      return db.select({
        id: positions.id, name: positions.name, sfen: positions.sfen,
        side: positions.side, legacyDate: positions.legacyDate, createdAt: positions.createdAt,
      }).from(positions).where(owned).orderBy(desc(positions.createdAt), positions.id)
    },
    async save(entry: Entry) {
      const inserted = await db.insert(positions).values({ ...entry, ownerId })
        .onConflictDoNothing().returning({ id: positions.id })
      if (inserted.length) return true
      // A response may have been lost. Only acknowledge an identical retry.
      const [old] = await db.select().from(positions).where(matches(entry.id))
      return old?.name === entry.name && old.sfen === entry.sfen &&
        old.side === entry.side && old.legacyDate === (entry.legacyDate ?? null)
    },
    async remove(id: string) {
      await db.delete(positions).where(matches(id))
    },
  }
}
