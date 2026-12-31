import { EventEmitter } from "node:events"
import { PassThrough } from "node:stream"
import { afterEach, expect, test, vi } from "vitest"
import { app } from "../../../app.ts"
import { runAnalysis } from "../../../services/analysis.ts"
import { analyze } from "../../../infrastructure/engine/engine.ts"

const spawn = vi.hoisted(() => vi.fn())
vi.mock("node:child_process", () => ({ spawn }))

function engine() {
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    killed: false,
    kill: vi.fn((_signal: string) => {
      child.killed = true
      child.stdout.end()
    }),
  })
  spawn.mockReturnValueOnce(child)
  return child
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  spawn.mockReset()
})

test.each([
  ["8k/7G1/6K2/9/9/9/9/9/9 w - 1", "mate"],
  ["6K1k/9/8G/9/9/9/9/9/9 w - 1", "noMoves"],
])("合法手がない局面ではエンジンを起動しない（%s）", async (sfen, terminal) => {
  await expect(analyze(sfen)).resolves.toEqual({ sfen, candidates: [], terminal })
  expect(spawn).not.toHaveBeenCalled()
})

test.each([
  ["起動失敗", "spawn failed"],
  ["入力失敗", "broken pipe"],
  ["途中終了", "Engine exited early"],
  ["時間切れ", "Engine timeout"],
])("%sでもタイマーと解析枠を解放し、次の解析に成功する", async (mode, message) => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  const child = engine()
  const failed = expect(runAnalysis()).rejects.toThrow(message)
  if (mode === "起動失敗") child.emit("error", new Error(message))
  if (mode === "入力失敗") child.stdin.emit("error", new Error(message))
  if (mode === "途中終了") child.stdout.end()
  if (mode === "時間切れ") {
    vi.advanceTimersByTime(14999)
    expect(child.kill).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
  }
  await failed
  expect(child.kill).toHaveBeenCalledWith("SIGKILL")
  expect(vi.getTimerCount()).toBe(0)

  const next = engine()
  const result = runAnalysis(undefined, [], undefined, true)
  next.stdout.end("usiok\nreadyok\ninfo depth 8 multipv 1 score cp 20 pv 2g2f\nbestmove 2g2f\n")
  await expect(result).resolves.toMatchObject({ bestmove: "2g2f" })
  expect(next.kill).toHaveBeenCalledWith("SIGKILL")
  expect(vi.getTimerCount()).toBe(0)
})

test("解析中のリクエストは429、エンジン異常終了は詳細を隠して503を返す", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {})
  const child = engine()
  const active = app.request("/api/analysis")
  const busy = await app.request("/api/analysis")
  expect(busy.status).toBe(429)
  expect(await busy.json()).toEqual({ error: "解析中です。少し待って再度お試しください。" })
  expect(spawn).toHaveBeenCalledTimes(1)
  child.stdout.end()
  const response = await active
  expect(response.status).toBe(503)
  expect(await response.json()).toEqual({ error: "局面の解析に失敗しました" })
  expect(log).toHaveBeenCalledWith(expect.objectContaining({ message: "Engine exited early" }))
})
