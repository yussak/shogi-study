import { expect, test } from "vitest"
import { Position } from "tsshogi"
import { compareLines } from "../../domain/compare.ts"

const root = Position.newBySFEN("6g1k/7p1/6S1p/9/9/1g7/p8/1K5+B1/9 b RGPs 5")!
test("飛車の共通の狙いと位置による手筋の違い", () => {
  const before = root.sfen
  const facts = compareLines(root, [
    ["R*6a"],
    ["R*7a", "S*7g", "7a7g+"],
    ["R*8a"],
  ])
  expect(facts.common).toEqual(["３一の金を狙う"])
  expect(facts.rows[1]?.note).toContain("７七飛成")
  expect(facts.rows[2]?.note).toContain("８六の金")
  expect(root.sfen).toBe(before)
})
test("同じ手、違法な手、手番の変更、長すぎる読み筋を拒否", () => {
  for (const lines of [
    null,
    [],
    [["R*6a"]],
    [["R*6a"], ["R*6a"]],
    [["R*6a"], ["R*3a"]],
    [["R*6a"], ["!3a3b"]],
    [["R*6a"], ["R*7a", "R*6a"]],
    [["R*6a"], Array(17).fill("R*7a")],
  ])
    expect(() => compareLines(root, lines)).toThrow()
})

test("７一飛なら７七への銀打ちの王手に飛車で対応できる", () => {
  const rows = compareLines(root, [["R*6a"], ["R*7a"], ["R*8a"]]).rows
  expect(rows[1]?.note).toContain("７七銀打")
  expect(rows[1]?.note).toContain("７一の飛")
  expect(rows[0]?.note).not.toContain("７七銀打")
})

test("別々の金が５八に合流した後は、歩の移動元を置き換えない", () => {
  const position = Position.newBySFEN("4k4/9/9/9/9/9/1P7/9/3G1G2K b - 1")!
  const { rows } = compareLines(position, [
    ["6i6h", "5a5b", "6h5h", "5b5c", "8g8f"],
    ["4i4h", "5a5b", "4h5h", "5b5c", "8g8f"],
  ])
  expect(rows.map((row) => row.note)).toEqual([
    "６八の金は７七・６七・７八に利きます。",
    "４八の金は４七・３七・３八に利きます。",
  ])
})
