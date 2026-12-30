import { afterEach, expect, test, vi } from "vitest"
import { createTimer } from "./timer.ts"

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test("計測中かつ表示中だけ更新し、再開時にタイマーを重複させない", () => {
  vi.useFakeTimers()
  const doc = Object.assign(new EventTarget(), { hidden: false })
  vi.stubGlobal("window", {})
  vi.stubGlobal("document", doc)
  const tick = vi.fn()
  const timer = createTimer(tick, 100)
  expect(vi.getTimerCount()).toBe(0)
  timer.start()
  vi.advanceTimersByTime(500)
  doc.hidden = true
  doc.dispatchEvent(new Event("visibilitychange"))
  expect(vi.getTimerCount()).toBe(0)
  vi.advanceTimersByTime(5000)
  doc.hidden = false
  doc.dispatchEvent(new Event("visibilitychange"))
  timer.resume()
  expect(vi.getTimerCount()).toBe(1)
  vi.advanceTimersByTime(500)
  expect(timer.stop()).toBe(1000)
  expect(tick).toHaveBeenCalledTimes(10)
  expect(vi.getTimerCount()).toBe(0)
})
