import { expect, test } from "vitest"
import { app } from "../app.ts"
import { replay } from "../infrastructure/engine/analysis.ts"

test("real engine returns three distinct legal lines via Hono", async () => {
  const res = await app.request("/api/analysis")
  expect(res.status).toBe(200)
  const result = await res.json()
  expect(result.candidates).toHaveLength(3)
  expect(result.bestmove).toBe(result.candidates[0].move)
  const moves = new Set()
  for (const c of result.candidates) {
    expect(c.depth).toBe(8)
    expect(c.score.type).toBe("cp")
    expect(c.pv.length).toBeGreaterThan(1)
    expect(c.notation).toEqual(replay(c.pv))
    moves.add(c.move)
  }
  expect(moves.size).toBe(3)
}, 20000)

test("serves the board at the root", async () => {
  const response = await app.request("/")
  expect(response.status).toBe(200)
  expect(response.headers.get("content-type")).toContain("text/html")
  const html = await response.text()
  expect(html).toContain('id="board"')
  for (const [extension, mime] of [
    ["js", "javascript"],
    ["css", "text/css"],
  ]) {
    const asset = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)]
      .map((match) => match[1] ?? "")
      .find((path) => path.endsWith("." + extension))
    expect(asset).toBeDefined()
    const file = await app.request(asset!)
    expect(file.status).toBe(200)
    expect(file.headers.get("content-type")).toContain(mime)
  }
})

const interrupted = [
  "手合割：平手",
  "手数----指手---------消費時間--",
  "   1 ７六歩(77)   ( 0:01/00:00:01)",
  "*#定跡: ▲７六歩   ▲２六歩",
  "   2 ８四歩(83)",
  "   3 ２六歩(27)",
  "   4 中断         ( 0:01/00:00:02)",
  "まで3手で中断",
].join("\r\n")
function requestKif(kif: string, ply?: number) {
  return app.request("/api/kif", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kif, ply }),
  })
}
test("interruption and commentary do not advance the position", async () => {
  const game = await (await requestKif(interrupted)).json()
  expect(game.frames.map((f: { move: string }) => f.move)).toEqual([
    "",
    "7g7f",
    "8c8d",
    "2g2f",
  ])
  expect(game.result).toBe("中断")
  const analysis = await (await requestKif(interrupted, 3)).json()
  expect(analysis.sfen).toBe(game.frames[3].sfen)
  expect(analysis.sideToMove).toBe("white")
  expect(analysis.candidates).toHaveLength(3)
  for (const c of analysis.candidates) {
    expect(c.reason).toBeTruthy()
    expect(replay(c.pv, analysis.sfen)).toEqual(c.notation)
  }
}, 20000)
test("invalid moves, unknown input and out of range ply fail before search", async () => {
  for (const kif of ["garbage", interrupted.replace("７六歩", "７五歩")])
    expect((await requestKif(kif)).status).toBe(400)
  for (const ply of [-1, 0.5, 4])
    expect((await requestKif(interrupted, ply)).status).toBe(400)
})
