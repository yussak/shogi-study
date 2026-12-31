import { afterEach, expect, test, vi } from "vitest"
import { readSession, saveSession, type StudySession } from "./session.ts"

const session: StudySession = {
  kif: "1 ７六歩(77)",
  ply: 1,
  side: "w",
  moves: ["3c3d", "2g2f"],
  depth: 1,
  example: null,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

test("検討途中の手番と手順を復元し、別の例題を保存すると上書きする", () => {
  const data = new Map<string, string>()
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  })
  expect(readSession()).toBeUndefined()
  expect(saveSession(session)).toBe(true)
  expect(readSession()).toEqual(session)

  const next: StudySession = {
    kif: "平手",
    ply: 0,
    side: "b",
    moves: [],
    depth: 0,
    example: "opening",
  }
  expect(saveSession(next)).toBe(true)
  expect(readSession()).toEqual(next)
})

test.each([
  ["棋譜なし", { kif: undefined }],
  ["空の棋譜", { kif: "  " }],
  ["負の手数", { ply: -1 }],
  ["小数の手数", { ply: 1.5 }],
  ["不明な手番", { side: "x" }],
  ["配列以外の手順", { moves: "7g7f" }],
  ["文字列以外の指し手", { moves: ["3c3d", null] }],
  ["長すぎる指し手", { moves: ["1234567"] }],
  ["257手の手順", { moves: Array(257).fill("7g7f") }],
  ["負の検討位置", { depth: -1 }],
  ["小数の検討位置", { depth: 0.5 }],
  ["手順を超える検討位置", { depth: 3 }],
  ["不正な例題ID", { example: 1 }],
] as const)("%sを含む保存データは復元しない", (_, invalid) => {
  const raw = JSON.stringify({ ...session, ...invalid })
  vi.stubGlobal("localStorage", { getItem: () => raw })
  expect(readSession()).toBeUndefined()
})

test("上限の256手まで進んだ手順も復元できる", () => {
  const full = { ...session, moves: Array(256).fill("7g7f"), depth: 256 }
  vi.stubGlobal("localStorage", { getItem: () => JSON.stringify(full) })
  expect(readSession()).toEqual(full)
})

test("破損したJSONは復元しない", () => {
  vi.stubGlobal("localStorage", { getItem: () => "{" })
  expect(readSession()).toBeUndefined()
})

test("保存領域へのアクセスを拒否されても例外を画面に伝播させない", () => {
  function deny() {
    throw new DOMException("Storage blocked", "SecurityError")
  }
  vi.stubGlobal("localStorage", { getItem: deny, setItem: deny })
  expect(readSession()).toBeUndefined()
  expect(saveSession(session)).toBe(false)
})
