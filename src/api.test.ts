import { afterEach, expect, test, vi } from "vitest"
import { createApi } from "./client/api.ts"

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
