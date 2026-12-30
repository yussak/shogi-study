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
  finish(Response.json({ candidates: [], trends: [] }))
  await Promise.all([
    expect(first).rejects.toMatchObject({ name: "AbortError" }),
    expect(queued).rejects.toMatchObject({ name: "AbortError" }),
  ])
  expect(send).toHaveBeenCalledTimes(1)
  expect(cache.balance(analysisKey(0, []))).toBeUndefined()

  const result = { candidates: [], trends: [] }
  send.mockResolvedValueOnce(Response.json(result))
  await expect(analysis(2, [], 2)).resolves.toEqual(result)
  await expect(analysis(2, [], 2)).resolves.toEqual(result)
  expect(send).toHaveBeenCalledTimes(2)
})

test("同じ局面の同時解析をまとめ、別の手番は分ける", async () => {
  const current = () => 1
  const { analysis } = createAnalysisService(createApi(current), createStudyCache(), current, () => "棋譜")
  const send = vi.fn(async () => Response.json({ candidates: [], trends: [] }))
  vi.stubGlobal("fetch", send)
  await Promise.all([analysis(1, [], 1), analysis(1, [], 1), analysis(1, [], 1, true)])
  expect(send).toHaveBeenCalledTimes(2)
})
