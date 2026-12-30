import type { AnalysisResult, Candidate, Evaluation } from "../../shared/types/contracts.ts"
import { afterEach, expect, test, vi } from "vitest"
import { createApi } from "./api.ts"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test("解析待ちの間に局面が変わったら旧局面を再送しない", async () => {
  vi.useFakeTimers()
  let version = 1
  const api = createApi(() => version)
  const send = vi.fn().mockResolvedValue(Response.json({}, { status: 429 }))
  vi.stubGlobal("fetch", send)
  const request = api("kif", 0, version, { variation: [], scoreOnly: true })
  const aborted = expect(request).rejects.toMatchObject({ name: "AbortError" })
  await vi.advanceTimersByTimeAsync(100)
  version++
  await vi.advanceTimersByTimeAsync(300)
  await aborted
  expect(send).toHaveBeenCalledTimes(1)
})

test("混雑時は300ms後に同じ局面を再送し、成功した結果を返す", async () => {
  vi.useFakeTimers()
  const result = { score: { type: "cp", value: 100 } }
  const send = vi.fn()
    .mockResolvedValueOnce(Response.json({}, { status: 429 }))
    .mockResolvedValueOnce(Response.json(result))
  vi.stubGlobal("fetch", send)
  const request = createApi(() => 1)("棋譜", 2, 1, {
    variation: ["7g7f"],
    scoreOnly: true,
  })
  await vi.advanceTimersByTimeAsync(299)
  expect(send).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(1)
  await expect(request).resolves.toEqual(result)
  expect(send).toHaveBeenCalledTimes(2)
  expect(send.mock.calls[1]).toEqual(send.mock.calls[0])
})

test("混雑が続く場合は再試行を10回で打ち切り、エラーを返す", async () => {
  vi.useFakeTimers()
  const send = vi.fn(async () => Response.json({ error: "混雑中" }, { status: 429 }))
  vi.stubGlobal("fetch", send)
  const request = createApi(() => 1)("棋譜", 0, 1, { variation: [] })
  const failed = expect(request).rejects.toThrow("混雑中")
  await vi.advanceTimersByTimeAsync(3000)
  await failed
  expect(send).toHaveBeenCalledTimes(11)
})

test("不正な棋譜は再送せずAPIのエラーを返す", async () => {
  const send = vi.fn().mockResolvedValue(
    Response.json({ error: "棋譜が不正です" }, { status: 400 }),
  )
  vi.stubGlobal("fetch", send)
  await expect(createApi(() => 1)("不正な棋譜")).rejects.toThrow("棋譜が不正です")
  expect(send).toHaveBeenCalledTimes(1)
})

// npm run check で検証する。実際の通信は行わない。
async function checkOptions(api: ReturnType<typeof createApi>) {
  const conflict = {
    variation: [],
    positionOnly: true as const,
    compareLines: [["7g7f"]],
  }
  // @ts-expect-error 局面取得と手順比較は同時に指定できない
  await api("kif", 0, 1, conflict)
  // @ts-expect-error 評価値のみの取得と局面取得は排他
  await api("kif", 0, 1, { variation: [], positionOnly: true, scoreOnly: true })
  // @ts-expect-error 候補手には読み筋も必要
  await api("kif", 0, 1, { variation: [], outlookMoves: ["7g7f"] })
}

// npm run check で解析結果の矛盾を検出する。
function checkResults(candidate: Candidate) {
  const score = candidate.score
  // @ts-expect-error 通常局面には評価値が必要
  const missing: Evaluation = {}
  // @ts-expect-error 終局には評価値を付けられない
  const both: Evaluation = { terminal: "mate", score }
  // @ts-expect-error 通常局面の詳細解析には候補手が必要
  const empty: AnalysisResult = { candidates: [], trends: [] }
  // @ts-expect-error 合法手がない局面に候補手は存在しない
  const illegal: AnalysisResult = { terminal: "noMoves", candidates: [candidate], trends: [] }
  const mixed = { terminal: "mate", candidates: [candidate] } as const
  // @ts-expect-error 変数を経由しても終局の簡易評価に候補手を混ぜられない
  const invalid: Evaluation = mixed
}
