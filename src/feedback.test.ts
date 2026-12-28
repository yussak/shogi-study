import { test, expect } from "vitest"
import {
  opposite,
  grade,
  outlook,
  assess,
  isMatedScore,
} from "./client/feedback.ts"
const cp = (value: number) => ({ type: "cp", value }) as const
const mate = (value: number | "+" | "-") => ({ type: "mate", value }) as const
const best = { move: "7g7f", score: cp(-850), depth: 8 }
const before = {
  candidates: [best, { move: "2g2f", score: cp(-890), depth: 8 }],
}
test("劣勢でも最善手と好手がある", () => {
  expect(outlook(best.score).label).toBe("劣勢")
  expect(assess(before, "7g7f", { score: cp(870), depth: 8 }).label).toBe(
    "最善手",
  )
  expect(assess(before, "2g2f", { score: cp(950), depth: 8 }).label).toBe(
    "好手",
  )
})
test("候補外の着手を指した側の視点で評価する", () => {
  const result = assess(before, "6g6f", { score: cp(1200), depth: 8 })
  expect(result.label).toBe("悪手")
  expect(result.change).toBe("-850 → -1200（変化 -350）")
  expect(result.alternative).toBe(best)
  expect(assess(before, "6g6f", { score: cp(1200), depth: 6 }).label).toBe(
    "判定保留",
  )
})
test("点差ごとの判定", () => {
  expect(
    [50, 51, 150, 151, 300, 301, 600, 601].map((n) => grade(cp(0), cp(-n))),
  ).toEqual([
    "好手",
    "まずまず",
    "まずまず",
    "疑問手",
    "疑問手",
    "悪手",
    "悪手",
    "大悪手",
  ])
})
test("詰みと点数を分離する", () => {
  expect(opposite(mate("-"))).toEqual(mate("+"))
  expect(grade(mate(3), cp(2000))).toBe("詰みを逃した可能性")
  expect(grade(cp(300), mate(-1))).toBe("詰みを許す")
  expect(
    assess(before, "6g6f", { score: mate(1), depth: 8 }).change,
  ).not.toContain("変化")
  expect(assess(before, "6g6f", undefined).label).toBe("詰み")
})

test("相手の悪手は自分の評価が上がる", () => {
  const position = { candidates: [{ ...best, score: cp(200) }] }
  const result = assess(position, "6g6f", { score: cp(350), depth: 8 }, false)
  expect(result.change).toBe("-200 → +350（変化 +550）")
  expect(result.label).toBe("悪手")
  expect(
    assess(position, "6g6f", { score: mate(3), depth: 8 }, false).change,
  ).toBe("-200 → 3手で詰み")
})

test("手番側の負の詰み評価と、詰ませる側や通常の劣勢を区別する", () => {
  expect(isMatedScore(mate(-2))).toBe(true)
  expect(isMatedScore(mate("-"))).toBe(true)
  expect(isMatedScore(mate(3))).toBe(false)
  expect(isMatedScore(cp(-3000))).toBe(false)
  expect(isMatedScore(undefined)).toBe(false)
})

test("推定勝率は視点を反転しても合計100％で、詰みだけが両端になる", () => {
  expect(outlook(cp(0)).width).toBe(50)
  expect(outlook(cp(600)).width).toBe(73)
  expect(outlook(cp(-600)).width).toBe(27)
  expect(outlook(cp(9999)).width).toBe(99)
  expect(outlook(cp(-9999)).width).toBe(1)
  expect(outlook(mate("+")).width).toBe(100)
  expect(outlook(mate("-")).width).toBe(0)
})
