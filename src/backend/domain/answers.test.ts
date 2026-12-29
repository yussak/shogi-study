import { formatMove, Position } from "tsshogi"
import { expect, test } from "vitest"
import {
  blank,
  complete,
  prefixLength,
  dailyIndex,
  dayKey,
} from "../../shared/answers.ts"
import { puzzles } from "../../shared/tsume.ts"

const moves = [
  ["４一龍", "４一玉", "４二金打"],
  ["１二銀", "１二銀", "３一飛成"],
  ["２三桂", "２三香", "２二銀"],
  ["１二金", "１二玉", "１三龍"],
  ["１一飛打", "１一銀", "２三飛成"],
  ["２三桂", "２三金", "１二銀打"],
]
for (const [i, line] of moves.entries())
  test("第" + (i + 1) + "問の入力", () => {
    const answers = line.map((s) => ({
      file: s[0],
      rank: s[1],
      piece: s[2],
      suffix: s.slice(3),
    }))
    expect(complete(answers)).toBe(true)
    expect(prefixLength(puzzles[i], answers)).toBe(3)
    answers[1].file = "同"
    answers[1].rank = ""
    expect(prefixLength(puzzles[i], answers)).toBe(3)
    answers[2].suffix = "不成"
    expect(prefixLength(puzzles[i], answers)).toBe(2)
    answers[1].piece = "歩"
    expect(prefixLength(puzzles[i], answers)).toBe(1)
    answers[0].file = "９"
    expect(prefixLength(puzzles[i], answers)).toBe(0)
  })
test("日付ごとに１問、年をまたいでも順番を保つ", () => {
  expect(complete(blank())).toBe(false)
  expect(dayKey(new Date(2026, 0, 1))).toBe("2026-01-01")
  expect(dailyIndex("2027-01-01", 6)).toBe(
    (dailyIndex("2026-12-31", 6) + 1) % 6,
  )
})

test("全問の手順を入力欄から回答できる", () => {
  for (const puzzle of puzzles) {
    const pos = Position.newBySFEN(puzzle.sfen)!
    const answers = puzzle.line.map((usi) => {
      const move = pos.createMoveByUSI(usi)!
      const name = formatMove(pos, move, { compatible: true }).slice(1)
      pos.doMove(move)
      expect(name).toMatch(
        /^[１２３４５６７８９][一二三四五六七八九][玉飛角金銀桂香歩龍馬と杏圭全](打|成|不成|右|左|直|上|引|寄)?$/,
      )
      return {
        file: name[0],
        rank: name[1],
        piece: name[2],
        suffix: name.slice(3),
      }
    })
    expect(prefixLength(puzzle, answers)).toBe(3)
  }
})

test("既存の日付を維持し、拡張後は30日間で全問を出題する", () => {
  expect(dailyIndex("2026-12-27", 30)).toBe(0)
  expect(dailyIndex("2027-01-01", 30)).toBe(5)
  expect(dailyIndex("2027-01-02", 30)).toBe(6)
  const cycle = Array.from({ length: 30 }, (_, i) =>
    dailyIndex(
      new Date(Date.UTC(2027, 0, i + 2)).toISOString().slice(0, 10),
      30,
    ),
  )
  expect(new Set(cycle).size).toBe(30)
})
