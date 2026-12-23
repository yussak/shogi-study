import { readFileSync } from "node:fs"
import { Hono } from "hono"
import { analyze } from "./engine.ts"

export const app = new Hono()
const board = readFileSync(new URL("./board.html", import.meta.url), "utf8")
app.get("/", c => c.html(board))

let running: ReturnType<typeof analyze> | undefined

app.get("/api/analysis", async c => {
  c.header("Cache-Control", "no-store")
  // All callers analyze the same fixed position.
  running ??= analyze().finally(() => { running = undefined })
  return c.json(await running)
})
app.onError((error, c) => {
  console.error(error)
  return c.json({ error: "局面の解析に失敗しました" }, 503)
})
