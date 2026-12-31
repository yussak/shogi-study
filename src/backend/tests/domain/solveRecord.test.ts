import { expect, test } from "vitest"
import { solveRecord, solveSummary } from "../../../shared/solveRecord.ts"

const record = {
  userId: "a", puzzleId: "one-1", solvedAt: 100000, elapsedMs: 35000, usedHint: true,
}

test("誤答・解答閲覧・中断では記録を作らない", () => {
  for (const kind of ["incorrect", "revealed", "interrupted"] as const)
    expect(solveRecord({ kind })).toBeUndefined()
  expect(solveSummary([], "a", "one-1")).toEqual({
    status: "未正解", count: 0, best: undefined,
  })
})

test("再正解は毎回数え、最短の回のヒント使用を参照する", () => {
  const fast = { ...record, solvedAt: 200000, elapsedMs: 21000, usedHint: false }
  const records = [record, fast, { ...record, solvedAt: 300000 }]
    .map(r => solveRecord({ kind: "correct", record: r })!)
  expect(solveSummary(records, "a", "one-1")).toEqual({
    status: "正解済み", count: 3, best: fast,
  })
  expect(solveSummary(records, "b", "one-1").count).toBe(0)
  expect(solveSummary(records, "a", "three-1").count).toBe(0)
})

test("秒未満で正解した0秒は有効で、不正な経過時間は拒否する", () => {
  const solve = (elapsedMs: number) =>
    solveRecord({ kind: "correct", record: { ...record, elapsedMs } })
  expect(solve(0)?.elapsedMs).toBe(0)
  for (const time of [-1, NaN, Infinity, 1.5]) expect(() => solve(time)).toThrow()
})
