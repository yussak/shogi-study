import { expect, test } from "vitest"
import { puzzles } from "../../shared/tsume.ts"
import { after, initialPosition, mates, solveThree } from "./tsume.ts"
import { legalMoves } from "./kif.ts"

for (const [i, puzzle] of puzzles.entries()) {
  test(`第${i + 1}問の正解と失敗例`, () => {
    expect(solveThree(puzzle.sfen)).toEqual(puzzle.line)
    const p = initialPosition(puzzle.sfen)
    const first = after(p, puzzle.miss[0])
    expect(first.checked).toBe(true)
    expect(mates(after(first, puzzle.miss[1]))).toEqual([])
  })
}
test("1手詰、複数の初手、複数の最終手を除外", () => {
  expect(() => solveThree("8k/6+R2/9/9/9/9/9/9/9 b Sr2b4g3s4n4l18p 1")).toThrow(
    "1手詰",
  )
  for (const i of [2, 4]) {
    expect(() =>
      solveThree(puzzles[i].sfen.replace(" b ", " b G").replace("4g", "3g")),
    ).toThrow("一意")
  }
})
test("打ち歩詰めを認めない", () => {
  const p = initialPosition("8k/6+R2/9/9/9/9/9/9/9 b Pr2b4g4s4n4l17p 1")
  expect(p.isPawnDropMate(p.createMoveByUSI("P*1b")!)).toBe(true)
  expect(legalMoves(p)).not.toContain("P*1b")
})
test("玉の逃げと合駒を列挙する", () => {
  expect(
    legalMoves(after(initialPosition(puzzles[0].sfen), "2d4b+")),
  ).toContain("3a2a")
  expect(legalMoves(after(initialPosition(puzzles[3].sfen), "3c1c"))).toContain(
    "P*1b",
  )
})

test("問題集の初形と正解手順が重複しない", () => {
  expect(puzzles).toHaveLength(30)
  expect(new Set(puzzles.map((p) => p.sfen.split(" ")[0])).size).toBe(
    puzzles.length,
  )
  expect(new Set(puzzles.map((p) => p.line.join(" "))).size).toBe(
    puzzles.length,
  )
})
