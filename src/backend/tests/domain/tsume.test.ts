import { requiredAt } from "../../../shared/arrays.ts"
import { expect, test } from "vitest"
import { puzzles } from "../../../shared/tsume.ts"
import { onePuzzles } from "../../../shared/tsumeOne.ts"
import { fivePuzzles } from "../../../shared/tsumeFive.ts"
import { after, initialPosition, solve, winningLine } from "../../domain/tsume.ts"
import { legalMoves } from "../../domain/kif.ts"

for (const [depth, book] of [
  [1, onePuzzles],
  [3, puzzles],
  [5, fivePuzzles],
] as const) {
  const options = depth === 5 ? { tags: ["tsume-five"] } : {}
  for (const [i, puzzle] of book.entries()) {
    test(`${depth}手詰め 第${i + 1}問の正解と失敗例`, options, () => {
      expect(solve(puzzle.sfen, depth)).toEqual(puzzle.line)
      const p = initialPosition(puzzle.sfen)
      const first = after(p, requiredAt(puzzle.miss, 0))
      expect(first.checked).toBe(true)
      const escaped = after(first, requiredAt(puzzle.miss, 1))
      if (depth > 1)
        expect(winningLine(escaped, depth === 5 ? 3 : 1)).toBeNull()
    })
  }
}
test("3手で詰む問題を5手詰めに含めない", () => {
  expect(() => solve(requiredAt(puzzles, 0).sfen, 5)).toThrow()
})

const solveThree = (sfen: string) => solve(sfen, 3)
test("1手詰め、複数の初手、複数の最終手を除外", () => {
  expect(() => solveThree("8k/6+R2/9/9/9/9/9/9/9 b Sr2b4g3s4n4l18p 1")).toThrow(
    "1手詰め",
  )
  for (const i of [2, 4]) {
    expect(() =>
      solveThree(requiredAt(puzzles, i).sfen.replace(" b ", " b G").replace("4g", "3g")),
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
    legalMoves(after(initialPosition(requiredAt(puzzles, 0).sfen), "2d4b+")),
  ).toContain("3a2a")
  expect(legalMoves(after(initialPosition(requiredAt(puzzles, 3).sfen), "3c1c"))).toContain(
    "P*1b",
  )
})

test("問題集の初形と正解手順が重複しない", () => {
  expect(onePuzzles).toHaveLength(30)
  expect(fivePuzzles).toHaveLength(30)
  expect(puzzles).toHaveLength(30)
  const all = [...onePuzzles, ...puzzles, ...fivePuzzles]
  expect(new Set(all.map((p) => p.sfen.split(" ")[0])).size).toBe(all.length)
  expect(new Set(all.map((p) => p.line.join(" "))).size).toBe(all.length)
})
