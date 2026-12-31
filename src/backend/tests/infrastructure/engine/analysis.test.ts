import { expect, test } from "vitest"
import { Position } from "tsshogi"
import { parseInfo, replay, sfen, summarize } from "../../../infrastructure/engine/analysis.ts"

test("fixture is the position after two pawn moves", () => {
  const p = new Position()
  for (const move of ["7g7f", "3c3d"]) p.doMove(p.createMoveByUSI(move)!)
  expect(p.getSFEN(3)).toBe(sfen)
})

test("distinguishes signed cp, mate and bounds", () => {
  const info = (s: string) =>
    parseInfo("info depth 8 multipv 1 score " + s + " pv 2g2f")
  expect(info("cp -12")?.score).toEqual({ type: "cp", value: -12 })
  expect(info("mate 3")?.score).toEqual({ type: "mate", value: 3 })
  expect(info("mate -")?.score.value).toBe("-")
  expect(info("cp 32 lowerbound")).toBeUndefined()
})

test("does not backfill missing ranks with earlier depths", () => {
  expect(() =>
    summarize(
      [
        "info depth 8 score cp 12 multipv 1 pv 2g2f",
        "info depth 8 score cp 11 multipv 2 pv 6i7h",
        "info depth 7 score cp 10 multipv 3 pv 9g9f",
      ],
      "2g2f",
    ),
  ).toThrow("Incomplete")
})

test("validates later moves as well", () => {
  expect(() => replay(["2g2f", "9g9f"])).toThrow("Illegal")
})

test("銀成と銀不成の表記を残し、どちらの王手も同じラベルで示す", () => {
  const { candidates } = summarize(
    [
      "info depth 8 multipv 1 score cp 165 pv 3c2b+",
      "info depth 8 multipv 2 score cp 25 pv 3c2b",
    ],
    "3c2b+",
    "6g1k/7p1/6S1p/9/9/1g7/p8/1K5+B1/9 b RGPs 5",
    2,
  )
  expect(candidates.map((c) => c.purpose)).toEqual(["王手", "王手"])
  expect(candidates[0].notation[0]).toContain("２二銀成")
  expect(candidates[1]?.notation[0]).toContain("２二銀不成")
})

test("空の読み筋や候補なしの探索結果を採用しない", () => {
  for (const pv of ["", "   "]) {
    const line = "info depth 8 score cp 12 pv " + pv
    expect(parseInfo(line)).toBeUndefined()
    expect(() => summarize([line], "2g2f", sfen, 1)).toThrow("Incomplete")
  }
  expect(() => summarize([], "2g2f", sfen, 0)).toThrow("Inconsistent")
})
