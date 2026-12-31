import { expect, test } from "vitest"
import { Position } from "tsshogi"
import { compareLines } from "../../domain/compare.ts"

const root = Position.newBySFEN("6g1k/7p1/6S1p/9/9/1g7/p8/1K5+B1/9 b RGPs 5")!
test("飛車の共通の狙いと位置による手筋の違い", () => {
  const before = root.sfen
  const facts = compareLines(root, [["R*6a"], ["R*7a", "S*7g", "7a7g+"], ["R*8a"]])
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

test("16手まで再現し、17手目や4候補目は受け付けない", () => {
  const position = new Position()
  const line =
    "7g7f 3c3d 2g2f 8c8d 2f2e 8d8e 6i7h 4a3b 5g5f 5c5d 4g4f 6c6d 3g3f 7c7d 9g9f 1c1d".split(" ")
  expect(compareLines(position, [line, ["2g2f"]]).rows[0]?.line).toHaveLength(15)
  expect(() => compareLines(position, [[...line, "1g1f"], ["2g2f"]])).toThrow("Invalid comparison")
  expect(() => compareLines(position, [line, ["2g2f"], ["3g3f"], ["4g4f"]])).toThrow(
    "Invalid comparison",
  )
})

test("飛車打ちの「打」は一つだけ付け、同じ筋の利きを範囲で示す", () => {
  const position = Position.newBySFEN("4k4/9/9/9/9/9/9/9/4K4 b R 1")!
  const { rows } = compareLines(position, [["R*6e"], ["R*7e"]])
  expect(rows[0]?.title).toBe("☗６五飛打")
  expect(rows[0]?.note).toBe("６五の飛は６筋の６一〜６九に利きます。")
})

test("王手と駒取りを順番に示す", () => {
  const position = Position.newBySFEN("4k4/9/4p4/9/4R4/9/9/9/4K4 b - 1")!
  expect(compareLines(position, [["5e5c"], ["5e6e"]]).rows[0]?.note).toBe(
    "王手をかける・５三の歩を取る。",
  )
})

test("共通の狙いと片方だけの守りを区別する", () => {
  const position = Position.newBySFEN("4k4/9/9/9/3p1P3/9/9/9/4K4 b R 1")!
  const { common, rows } = compareLines(position, [["R*5e"], ["R*6d"]])
  expect(common).toEqual(["６五の歩を狙う"])
  expect(rows[0]?.note).toBe("王手をかける・４五の歩を守る。")
})

test("共通の効果が三つあっても先頭二つだけを表示する", () => {
  const position = Position.newBySFEN("4k4/9/9/9/3ppP3/9/9/9/4K4 b GS 1")!
  expect(compareLines(position, [["G*5f"], ["S*5f"]]).common).toEqual([
    "６五の歩を狙う",
    "５五の歩を狙う",
  ])
})
