import { drizzle } from "drizzle-orm/postgres-js"
import { migrate } from "drizzle-orm/postgres-js/migrator"
import postgres from "postgres"
import { developmentOwner, savedPositions, users } from "./schema.ts"

export async function setup(url: string, action: "migrate" | "seed") {
  const client = postgres(url, { max: 1 })
  const db = drizzle(client)
  try {
    if (action === "migrate") {
      await migrate(db, { migrationsFolder: "./drizzle" })
      return
    }
    if (client.options.database !== "shogi_dev" && !client.options.database.startsWith("shogi_test_")) {
      throw Error("シードは開発・テスト用DB専用です")
    }
    await db.transaction(async tx => {
      const ownerId = developmentOwner
      await tx.insert(users).values({ id: ownerId, name: "開発ユーザー" }).onConflictDoNothing()
      await tx.insert(savedPositions).values({
        id: "00000000-0000-4000-8000-000000000002",
        ownerId,
        name: "平手初期局面（後手で検討）",
        sfen: "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
        side: "w",
      }).onConflictDoNothing()
    })
  } finally {
    await client.end()
  }
}
