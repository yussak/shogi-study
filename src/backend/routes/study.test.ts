import { expect, test } from "vitest"
import { Position } from "tsshogi"
import { legalMoves, studyMoves, studyPosition } from "../domain/kif.ts"
import { app } from "../app.ts"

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

test("switch turns without sending non-alternating history to the engine", async () => {
  const start = await (await request([])).json()
  expect(start.legal).toContain("!8c8d")
  const moves = ["!8c8d", "!8d8e", "2g2f"]
  const branch = await (await request(moves)).json()
  expect(branch.labels.join(" ")).toMatch(/８四歩.*８五歩.*２六歩/)
  const replay = studyPosition(start.sfen, moves, 2)
  expect(replay.engineMoves).toEqual(["8d8e", "2g2f"])
  expect(replay.engineStart).toContain(" w ")
  const data = await (await request(moves, false)).json()
  expect(data.sfen).toBe(branch.sfen)
  expect(data.sideToMove).toBe("white")
  expect(branch.legal).toContain(data.bestmove)
  expect((await request(["!2g2f"])).status).toBe(400)
  expect((await request(["!!8c8d"])).status).toBe(400)
}, 20000)

test("drops use the selected hand, and a checked king must respond", () => {
  const sfen = "8k/9/9/9/9/9/9/9/K8 b Pp 1"
  const p = Position.newBySFEN(sfen)!
  expect(studyMoves(p)).toEqual(expect.arrayContaining(["P*5e", "!P*5e"]))
  expect(studyPosition(sfen, ["!P*5e"], 0).sfen).toContain(" b P ")
  expect(studyPosition(sfen, ["P*5e"], 0).sfen).toContain(" w p ")
  const check = "8k/8R/9/9/9/9/9/9/K8 w - 1"
  expect(studyMoves(Position.newBySFEN(check)!)).toEqual(
    legalMoves(Position.newBySFEN(check)!),
  )
  expect(() => studyPosition(check, ["!1b1a"], 0)).toThrow()
  expect(() => studyPosition(check, [], 0, true)).toThrow()
})
