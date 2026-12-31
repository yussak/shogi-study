import { test, expect } from "vitest"
import { verdict } from "./comparison.ts"
const row = (
  title: string,
  value: number,
  depth = 8,
  type: "cp" | "mate" = "cp",
) => ({
  title,
  reply: { depth, score: { type, value } },
})
test("比較は応手側の点数を反転し、50点差までなら差を強調しない", () => {
  expect(verdict([row("A", 100), row("B", 50)], true)).toContain("ほぼ同じ")
  expect(verdict([row("A", 120), row("B", -10)], true)).toBe("自分の有力手　B")
  expect(verdict([row("A", -70), row("B", 0)], false)).toBe("相手の有力手　A")
  expect(verdict([row("A", 0), row("B", 90, 6)], true)).toContain("深さ")
  expect(verdict([row("A", 0), row("B", 3, 8, "mate")], true)).toBe("")
})

test("比較対象や応手がなければ評価差を表示しない", () => {
  expect(verdict([], true)).toBe("")
  expect(verdict([row("A", 100), { title: "B" }], true)).toBe("")
})
