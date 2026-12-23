import { expect, test } from "vitest"
import { Position } from "tsshogi"
import { parseInfo, replay, sfen, summarize } from "./analysis.ts"
import { app } from "./app.ts"

test("fixture is the position after two pawn moves", () => {
  const p = new Position()
  for (const move of ["7g7f", "3c3d"]) p.doMove(p.createMoveByUSI(move)!)
  expect(p.getSFEN(3)).toBe(sfen)
})

test("distinguishes signed cp, mate and bounds", () => {
  const info = (s: string) => parseInfo("info depth 8 multipv 1 score " + s + " pv 2g2f")
  expect(info("cp -12")?.score).toEqual({ type: "cp", value: -12 })
  expect(info("mate 3")?.score).toEqual({ type: "mate", value: 3 })
  expect(info("mate -")?.score.value).toBe("-")
  expect(info("cp 32 lowerbound")).toBeUndefined()
})

test("does not backfill missing ranks with earlier depths", () => {
  expect(() => summarize([
    "info depth 8 score cp 12 multipv 1 pv 2g2f",
    "info depth 8 score cp 11 multipv 2 pv 6i7h",
    "info depth 7 score cp 10 multipv 3 pv 9g9f"
  ], "2g2f")).toThrow("Incomplete")
})

test("validates later moves as well", () => {
  expect(() => replay(["2g2f", "9g9f"])).toThrow("Illegal")
})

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
  expect(await response.text()).toContain('id="board"')
})
