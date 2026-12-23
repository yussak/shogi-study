import { expect, test } from "vitest"
import { Position } from "tsshogi"
import { legalMoves, studyPosition } from "./kif.ts"
import { app } from "./app.ts"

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

test("forced promotion, double pawn, and dead drops", () => {
  const sfen = "8k/4P4/9/9/9/9/9/9/K8 b P 1"
  const legal = legalMoves(Position.newBySFEN(sfen)!)
  expect(legal).toContain("5b5a+")
  expect(legal).not.toContain("5b5a")
  expect(legal).not.toContain("P*5e")
  expect(legal).not.toContain("P*4a")
  expect(legal).toContain("P*4e")
  expect(() => studyPosition(sfen, ["P*5e"], 0)).toThrow()
})
