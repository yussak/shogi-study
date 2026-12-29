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
