import { serveStatic } from "@hono/node-server/serve-static"
import { fileURLToPath } from "node:url"
import { Hono } from "hono"
import { api } from "./routes/api.ts"

export const app = new Hono()
const assets = serveStatic({
  root: fileURLToPath(new URL("../../dist/", import.meta.url)),
})
app.get("/", assets)
app.get("/assets/*", assets)
app.get("/tsume/*", assets)

app.route("/api", api)

app.onError((error, c) => {
  console.error(error)
  return c.json({ error: "局面の解析に失敗しました" }, 503)
})
