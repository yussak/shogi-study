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

// npm run check で検証する。実際の通信は行わない。
function checkOptions(api: ReturnType<typeof createApi>) {
  const conflict = {
    variation: [],
    positionOnly: true as const,
    compareLines: [["7g7f"]],
  }
  // @ts-expect-error 局面取得と手順比較は同時に指定できない
  api("kif", 0, 1, conflict)
  // @ts-expect-error 評価値のみの取得と局面取得は排他
  api("kif", 0, 1, { variation: [], positionOnly: true, scoreOnly: true })
  // @ts-expect-error 候補手には読み筋も必要
  api("kif", 0, 1, { variation: [], outlookMoves: ["7g7f"] })
}
