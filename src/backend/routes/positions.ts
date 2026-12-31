import { Hono } from "hono"
import postgres from "postgres"
import { Position } from "tsshogi"
import { positionRepository } from "../db/positions.ts"
import { developmentOwner } from "../db/schema.ts"

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export function positionRoutes(repo?: ReturnType<typeof positionRepository>) {
  const routes = new Hono()
  routes.use("*", async (c, next) => {
    c.header("Cache-Control", "no-store")
    await next()
  })
  routes.onError((_, c) => c.json({ error: "保存局面のDBに接続できません。" }, 503))
  routes.get("/mode", c => c.json({ remote: Boolean(repo) }))
  routes.get("/", async c => c.json({ entries: repo ? await repo.list() : null }))
  routes.put("/:id", async c => {
    if (!repo) return c.json({ error: "DB未設定" }, 503)
    if (!c.req.header("content-type")?.startsWith("application/json")) return c.body(null, 415)
    const id = c.req.param("id")
    const input = await c.req.json<Record<string, unknown>>().catch(() => null)
    const { name, sfen, side, legacyDate } = input ?? {}
    if (!uuid.test(id) || typeof name !== "string" || !name.trim() || name.length > 60 ||
        typeof sfen !== "string" || sfen.length > 512 || !Position.newBySFEN(sfen) ||
        (side !== "b" && side !== "w") ||
        (legacyDate != null && (typeof legacyDate !== "string" || legacyDate.length > 100))) {
      return c.json({ error: "局面の形式が不正です。" }, 400)
    }
    const ok = await repo.save({ id, name: name.trim(), sfen, side, legacyDate })
    return c.body(null, ok ? 204 : 409)
  })
  routes.delete("/:id", async c => {
    if (!repo) return c.json({ error: "DB未設定" }, 503)
    const id = c.req.param("id")
    if (!uuid.test(id)) return c.body(null, 400)
    await repo.remove(id)
    return c.body(null, 204)
  })
  return routes
}

export function configuredPositions() {
  if (process.env.DEV_POSITIONS !== "1") return positionRoutes()
  const url = process.env.DATABASE_URL
  if (!url || process.env.NODE_ENV === "production" ||
      !/^\/shogi_(dev|test_[a-z0-9_]+)$/.test(new URL(url).pathname)) {
    throw Error("固定ユーザーは開発・テスト用DB専用です")
  }
  return positionRoutes(positionRepository(postgres(url, { connect_timeout: 5 }), developmentOwner))
}
