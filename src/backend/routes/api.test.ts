import { afterEach, expect, test, vi } from "vitest"
import { app } from "../app.ts"
import { runAnalysis } from "../services/analysis.ts"

const analyze = vi.hoisted(() => vi.fn())
vi.mock("../infrastructure/engine/engine.ts", () => ({ analyze }))
afterEach(() => {
  analyze.mockReset()
})

const position = {
  kif: "手合割：平手\n手数----指手---------消費時間--\n1 ７六歩(77)",
  ply: 0,
}

function post(body: string) {
  return app.request("/api/kif", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  })
}

test.each([
  ["壊れたJSON", "{", 400, "KIF棋譜を貼り付けてください。"],
  ["棋譜の型違い", '{"kif":42}', 400, "KIF棋譜を貼り付けてください。"],
  ["サイズ超過", "x".repeat(262145), 413, "棋譜が長すぎます。"],
] as const)("%sは解析前に拒否する", async (_, body, status, error) => {
  const response = await post(body)
  expect(response.status).toBe(status)
  expect(await response.json()).toEqual({ error })
  expect(analyze).not.toHaveBeenCalled()
})

test.each([
  [{ compareLines: [["7g7f"]] }, "比較する手順を再現できません。"],
  [{ outlookMoves: ["7g7f", "2g2f", "5g5f", "6g6f"], outlookLine: ["7g7f"] }, "候補手が正しくありません。"],
  [{ outlookMoves: [null], outlookLine: ["7g7f"] }, "候補手が正しくありません。"],
  [{ outlookMoves: ["7g7f"], outlookLine: [] }, "読み筋が正しくありません。"],
  [{ outlookMoves: ["7g7f"], outlookLine: ["2g2f"] }, "読み筋が正しくありません。"],
  [{ outlookMoves: ["7g7f"], outlookLine: ["7g7f", "7g7f"] }, "読み筋を再現できません。"],
] as const)("不正な比較・形勢解説の入力は400を返す %j", async (options, error) => {
  const response = await post(JSON.stringify({ ...position, ...options }))
  expect(response.status).toBe(400)
  expect(await response.json()).toEqual({ error })
  expect(analyze).not.toHaveBeenCalled()
})

test("解析中の棋譜リクエストは新たに探索せず429を返す", async () => {
  let finish!: () => void
  const pending = new Promise<void>((resolve) => {
    finish = resolve
  })
  analyze.mockReturnValueOnce(pending)
  const active = runAnalysis()
  try {
    const response = await post(JSON.stringify(position))
    expect(response.status).toBe(429)
    expect(await response.json()).toEqual({ error: "解析中です。少し待って再度お試しください。" })
    expect(analyze).toHaveBeenCalledTimes(1)
  } finally {
    finish()
    await active
  }
})

test.each(["mate", "noMoves"])("終局 %s では評価値を返さない", async (terminal) => {
  analyze.mockResolvedValue({ terminal, candidates: [] })
  for (const scoreOnly of [true, false]) {
    const response = await post(JSON.stringify({ ...position, scoreOnly }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(
      scoreOnly ? { terminal } : { terminal, candidates: [], trends: [] },
    )
  }
})

test("詰みの予測は終局ではなく評価値として返す", async () => {
  const score = { type: "mate", value: 3 }
  analyze.mockResolvedValueOnce({ candidates: [{ score }] })
  const response = await post(JSON.stringify({ ...position, scoreOnly: true }))
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ score })
})
