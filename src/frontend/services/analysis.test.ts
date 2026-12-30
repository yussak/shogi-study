import { requiredAt } from "../../shared/arrays.ts"
import { afterEach, expect, test, vi } from "vitest"
import { analysisKey, createStudyCache } from "../state/state.ts"
import { createAnalysisService } from "./analysis.ts"
import { createApi } from "./api.ts"

afterEach(() => {
  vi.unstubAllGlobals()
})

test("局面移動後は古い解析を保存せず、待機中の旧局面も送信しない", async () => {
  let version = 1
  const current = () => version
  const cache = createStudyCache()
  const { analysis, evaluate } = createAnalysisService(
    createApi(current),
    cache,
    current,
    () => "棋譜",
  )
  let finish!: (response: Response) => void
  const pending = new Promise<Response>((resolve) => {
    finish = resolve
  })
  const send = vi.fn().mockReturnValueOnce(pending)
  vi.stubGlobal("fetch", send)
  const first = analysis(0, [], 1)
  const queued = evaluate(1, [], 1)
  await Promise.resolve()
  expect(send).toHaveBeenCalledTimes(1)
  version++
  finish(Response.json({ terminal: "mate", candidates: [], trends: [] }))
  await Promise.all([
    expect(first).rejects.toMatchObject({ name: "AbortError" }),
    expect(queued).rejects.toMatchObject({ name: "AbortError" }),
  ])
  expect(send).toHaveBeenCalledTimes(1)
  expect(cache.balance(analysisKey(0, []))).toBeUndefined()

  const result = { terminal: "mate", candidates: [], trends: [] }
  send.mockResolvedValueOnce(Response.json(result))
  await expect(analysis(2, [], 2)).resolves.toEqual(result)
  await expect(analysis(2, [], 2)).resolves.toEqual(result)
  expect(send).toHaveBeenCalledTimes(2)
})

test("通信失敗後も同じ局面の評価値を取得でき、詳細解析を再試行できる", async () => {
  const current = () => 1
  const cache = createStudyCache()
  const { analysis, evaluate } = createAnalysisService(
    createApi(current),
    cache,
    current,
    () => "棋譜",
  )
  const score = { score: { type: "cp", value: 20 } }
  const result = { terminal: "mate", candidates: [], trends: [] }
  const send = vi.fn()
    .mockRejectedValueOnce(new TypeError("通信失敗"))
    .mockResolvedValueOnce(Response.json(score))
    .mockResolvedValueOnce(Response.json(result))
  vi.stubGlobal("fetch", send)

  const first = analysis(0, [], 1)
  const queued = evaluate(0, [], 1)
  await expect(first).rejects.toThrow("通信失敗")
  await expect(queued).resolves.toEqual(score)
  expect(JSON.parse(requiredAt(send.mock.calls, 1)[1].body)).toMatchObject({ scoreOnly: true })
  expect(cache.candidates(analysisKey(0, []))).toBeUndefined()
  await expect(analysis(0, [], 1)).resolves.toEqual(result)
  expect(cache.candidates(analysisKey(0, []))).toEqual(result)
})
