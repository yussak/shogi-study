import { expect, test } from "vitest"
import { app } from "../../app.ts"

const kif =
  "手合割：平手\n手数----指手---------消費時間--\n1 ７六歩(77)\n2 ３四歩(33)\n3 ２六歩(27)"
const request = (variation: unknown, positionOnly = true) =>
  app.request("/api/kif", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kif, ply: 2, variation, positionOnly }),
  })

test("main line and branch remain independent, including analysis", async () => {
  const start = await (await request([])).json()
  expect(start.lastReason).toContain("角交換")
  expect(start.legal).toContain("8h2b")
  expect(start.legal).toContain("8h2b+")
  const moves = ["8h2b+", "3a2b", "B*5e"]
  const branch = await (await request(moves)).json()
  expect(branch.labels).toHaveLength(3)
  const capture = await (await request(["8h2b+"])).json()
  expect(capture.lastReason).toContain("馬")
  expect(branch.sfen).toContain(" w b 6")
  const analysis = await (await request(moves, false)).json()
  expect(analysis.sfen).toBe(branch.sfen)
  expect(analysis.sideToMove).toBe("white")
  expect(branch.legal).toContain(analysis.bestmove)
  expect(await (await request([])).json()).toEqual(start)
}, 20000)

test("reject invalid drops, illegal moves, and malformed branch data", async () => {
  for (const v of [
    ["P*5e"],
    ["8h2b+", "8h2b"],
    ["8h2b+\n"],
    ["7g7f"],
    "7g7f",
    [null],
    Array(257).fill("7g7f"),
  ])
    expect((await request(v)).status).toBe(400)
})

test("switch turns without sending non-alternating history to the engine", async () => {
  const start = await (await request([])).json()
  expect(start.legal).toContain("!8c8d")
  const moves = ["!8c8d", "!8d8e", "2g2f"]
  const branch = await (await request(moves)).json()
  expect(branch.labels.join(" ")).toMatch(/８四歩.*８五歩.*２六歩/)
  const data = await (await request(moves, false)).json()
  expect(data.sfen).toBe(branch.sfen)
  expect(data.sideToMove).toBe("white")
  expect(branch.legal).toContain(data.bestmove)
  expect((await request(["!2g2f"])).status).toBe(400)
  expect((await request(["!!8c8d"])).status).toBe(400)
}, 20000)

test.each([
  {
    options: { compareLines: [["2g2f"], ["7g7f"]] },
    error: "比較する手順を再現できません。",
  },
  {
    options: { outlookMoves: ["2g2f"], outlookLine: ["2g2f", "7g7f"] },
    error: "読み筋を再現できません。",
  },
])("局面から再現できない手順を拒否する $error", async ({ options, error }) => {
  const response = await app.request("/api/kif", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kif, ply: 2, ...options }),
  })
  expect(response.status).toBe(400)
  expect(await response.json()).toEqual({ error })
})

test.each([
  { positionOnly: true, compareLines: [["2g2f"], ["8h2b+"]] },
  { positionOnly: true, scoreOnly: true },
  { scoreOnly: true, outlookMoves: ["2g2f"], outlookLine: ["2g2f"] },
  { outlookMoves: ["2g2f"] },
  { outlookLine: ["2g2f"] },
  { ply: undefined, positionOnly: true },
])("解析の種類が一意に決まらない指定を拒否する %o", async (options) => {
  const response = await app.request("/api/kif", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kif, ply: 2, ...options }),
  })
  expect(response.status).toBe(400)
  expect(await response.json()).toEqual({ error: "解析の指定が正しくありません。" })
})
