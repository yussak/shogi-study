import { expect, test } from "vitest"
import { analysisKey, createStudyCache, type Analysis, type Trial } from "./state.ts"

const analysis: Analysis = { terminal: "mate", candidates: [], trends: [] }
const score = { score: { type: "cp", value: 50 } } as const
const pawn: Trial = {
  move: "7g7f",
  label: "７六歩",
  reason: "角道を開ける",
  trial: true,
  otherTurn: false,
}
const rookPawn = {
  ...pawn,
  move: "2g2f",
  label: "２六歩",
  reason: "飛車先を突く",
}

test("本譜の手数、検討手順、手番が違う局面の解析を混同しない", () => {
  const cache = createStudyCache()
  cache.saveAnalysis(analysisKey(2, ["7g7f"]), analysis)
  expect(cache.candidates(analysisKey(2, ["7g7f"], false))).toEqual(analysis)
  expect(cache.balance(analysisKey(4, ["7g7f"]))).toBeUndefined()
  expect(cache.balance(analysisKey(2, ["2g2f"]))).toBeUndefined()
  expect(cache.balance(analysisKey(2, ["7g7f"], true))).toBeUndefined()
})

test("詳細解析は先に保存した評価値を置き換え、無効化後に古い値が復活しない", () => {
  const cache = createStudyCache()
  cache.saveScore("a", score)
  expect(cache.balance("a")).toEqual(score)
  expect(cache.candidates("a")).toBeUndefined()
  cache.saveAnalysis("a", analysis)
  expect(cache.balance("a")).toEqual(analysis)
  cache.invalidate("a")
  expect(cache.balance("a")).toBeUndefined()
})

test("評価値が遅れて届いても詳細解析を優先する", () => {
  const cache = createStudyCache()
  cache.saveAnalysis("a", analysis)
  cache.saveScore("a", score)
  expect(cache.balance("a")).toEqual(analysis)
})

test("解析は100局面まで保持し、101件目で最も古い局面だけを除く", () => {
  const cache = createStudyCache()
  for (let i = 0; i < 100; i++) cache.saveAnalysis(String(i), analysis)
  expect(cache.balance("0")).toEqual(analysis)
  cache.saveAnalysis("100", analysis)
  expect(cache.balance("0")).toBeUndefined()
  expect(cache.balance("1")).toEqual(analysis)
  expect(cache.balance("100")).toEqual(analysis)
})

test("同じ指し手の再選択では重複させず、直近の異なる手と比較する", () => {
  const cache = createStudyCache()
  expect(cache.recordTrial("a", pawn)).toEqual([pawn])
  expect(cache.recordTrial("a", pawn)).toEqual([pawn])
  expect(cache.recordTrial("a", rookPawn)).toEqual([rookPawn, pawn])
  const updated = { ...pawn, reason: "角の利きを通す" }
  expect(cache.recordTrial("a", updated)).toEqual([updated, rookPawn])
})

test("比較履歴は256局面まで保持し、257件目で最も古い局面だけを除く", () => {
  const cache = createStudyCache()
  for (let i = 0; i < 256; i++) cache.recordTrial(String(i), pawn)
  expect(cache.recordTrial("0", rookPawn)).toEqual([rookPawn, pawn])
  cache.recordTrial("256", pawn)
  expect(cache.recordTrial("1", rookPawn)).toEqual([rookPawn, pawn])
  expect(cache.recordTrial("0", pawn)).toEqual([pawn])
})

test("初期化で解析結果・評価値・比較履歴をすべて消す", () => {
  const cache = createStudyCache()
  cache.saveAnalysis("a", analysis)
  cache.saveScore("b", score)
  cache.recordTrial("a", pawn)
  cache.clear()
  expect(cache.balance("a")).toBeUndefined()
  expect(cache.balance("b")).toBeUndefined()
  expect(cache.recordTrial("a", rookPawn)).toEqual([rookPawn])
})
