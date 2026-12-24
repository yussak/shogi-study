import { expect, test } from "vitest"
import { Position } from "tsshogi"
import { positionNotes, trends } from "./positionNotes.ts"
import { studyPosition } from "./kif.ts"
import { sfen } from "./analysis.ts"

test("角交換で成りと持ち駒を二重に数えず、打っても増減は変わらない", () => {
  const start = Position.newBySFEN(sfen)!
  const notes = (...moves: string[]) =>
    positionNotes(
      studyPosition(sfen, moves, 2).position,
      start,
      moves.length + 2,
      true,
    )
  expect(notes("8h2b+").material).toBe("先手は角1枚増")
  expect(notes("8h2b+", "3a2b", "B*5e").material).toContain("増減はありません")
})

test("浮き駒より王手を優先し、詰みなら応手を促さない", () => {
  const p = Position.newBySFEN("4k4/9/9/4r4/4S4/9/9/9/4K4 b - 1")!
  expect(positionNotes(p, p, 0, true).point).toContain("５五の銀")
  const check = Position.newBySFEN("4k4/9/9/4r4/9/9/9/9/4K4 b - 1")!
  expect(positionNotes(check, check, 0, true).point).toContain("王手")
  const mate = Position.newBySFEN("k8/9/9/9/9/9/4g4/4g4/4K4 b - 1")!
  expect(positionNotes(mate, mate, 0, false).point).toContain("詰んでいます")
})

test("異なる応手を同じ表記だけでまとめず、詰みと評価値の差は出さない", () => {
  const p = Position.newBySFEN(sfen)!
  const a = {
    move: "2g2f",
    pv: ["2g2f", "8c8d"],
    notation: ["☗２六歩", "☖８四歩"],
    score: { type: "cp", value: 60 },
  }
  const b = {
    move: "7i7h",
    pv: ["7i7h", "8c8d"],
    notation: ["☗７八銀", "☖８四歩"],
    score: { type: "cp", value: 30 },
  }
  expect(trends(p, [a, b]).join("")).toContain("８四歩")
  expect(trends(p, [a, b]).join("")).toContain("30点")
  expect(
    trends(p, [
      a,
      { ...b, pv: ["7i7h", "P*8d"], score: { type: "mate", value: "-" } },
    ]),
  ).toEqual([])
})
