import { expect, test } from "vitest"
import { Position } from "tsshogi"
import { blockedThreat, unknownReason } from "../../shared/moveIntent.ts"
import { summarize } from "../infrastructure/engine/analysis.ts"
import { explainMove } from "./hints.ts"

const rook = "6g1k/7p1/6S1p/9/9/1g7/p8/1K5+B1/9 b RGPs 5"
const dojo = "6g1k/7p1/6S1p/9/4+B4/9/pp7/1G5+r1/K8 b Gs 1"

test("玉の周囲を守る金と、同じ筋でも両取りになる場合を区別", () => {
  for (const move of ["R*6a", "R*7a"]) {
    const hint = explainMove(rook, move)
    expect(hint.purpose).toBe("守りの金を狙う")
    expect(hint.reason).toContain("２一・２二を守る３一の金")
  }
  expect(explainMove(rook, "R*8a")).toMatchObject({
    purpose: "両取り",
    reason: expect.stringContaining("３一の金と８六の金"),
  })
  expect(explainMove(rook, "P*2c").purpose).toBe("と金を狙う")
})
test("読み筋で取った駒を使う場合だけ活用を示す", () => {
  const hint = explainMove(dojo, "5e2h", "S*9f", "R*3f")
  expect(hint.purpose).toBe("取った飛を活用")
  expect(hint.reason).toContain("３六に打ちます")
  expect(explainMove(dojo, "5e2h").purpose).not.toBe(hint.purpose)
  expect(explainMove(dojo, "3c2b", "3a2b", "5e2h").reason).toContain("２八の龍")
})
test("単なる歩取りと歩成の阻止を両手番で区別", () => {
  expect(explainMove("8k/9/9/9/4p4/4P4/9/9/K8 b - 1", "5f5e").purpose).toBe("")
  expect(explainMove("8k/9/9/9/9/4p4/4P4/9/K8 b - 1", "5g5f").purpose).toBe(
    "歩成を防ぐ",
  )
  expect(explainMove("8k/9/4p4/4P4/9/9/9/9/K8 w - 1", "5c5d").purpose).toBe(
    "歩成を防ぐ",
  )
})
test("龍の利きを消して玉で取り返す手と玉のそばの金を補強する手", () => {
  const take = explainMove(dojo, "5e2h", "8g8h+", "9i8h")
  expect(take.purpose).toBe("玉で取り返す準備")
  expect(take.reason).toContain("龍を取って８八への利きを消します")
  expect(explainMove(dojo, "G*8i", "8g8h+", "5e8h").purpose).toBe(
    "玉の守りを厚くする",
  )
})

test("飛車先と端歩は後ろから利いている駒を確認する", () => {
  const root = new Position().sfen
  expect(explainMove(root, "2g2f").reason).toContain("２八の飛車")
  expect(explainMove(root.replace(" b ", " w "), "8c8d").reason).toContain(
    "８二の飛車",
  )
  expect(explainMove(root, "1g1f").reason).toContain("１九の香")
  expect(explainMove(root, "5i6h").reason).toContain("７九の銀")
  expect(explainMove("8k/9/9/9/9/9/7P1/7S1/K6R1 b - 1", "2g2f").reason).toBe(
    unknownReason,
  )
  expect(explainMove("8k/9/9/9/9/9/8P/9/K8 b - 1", "1g1f").reason).toBe(
    unknownReason,
  )
})

test("移動前後で利きが変わる場合だけ逃げ、ひも、角道を説明する", () => {
  expect(explainMove("8k/9/9/4p4/4S4/9/9/9/K8 b - 1", "5e4f").purpose).toBe(
    "銀を逃がす",
  )
  expect(explainMove("8k/9/9/9/9/9/4S4/9/K3G4 b - 1", "5i5h").reason).toContain(
    "５七の銀",
  )
  expect(explainMove("k8/9/9/9/9/9/5P3/4B4/K8 b - 1", "4g4f").purpose).toBe(
    "角の利きを通す",
  )
})

test("5手目まで初手の駒を追い、他の駒の成りを初手の狙いにしない", () => {
  const start = "8k/9/9/9/4S4/9/9/9/K8 b - 1"
  const result = summarize(
    ["info depth 8 score cp 10 pv 5e5d 1a1b 9i9h 1b1a 5d5c+"],
    "5e5d",
    start,
    1,
  )
  expect(result.candidates[0].reason).toContain(
    "5手目に、５四の銀が５三で成ります",
  )
  expect(
    explainMove(start, "9i9h", "1a1b", "5e5d", "1b1a", "5d5c+").reason,
  ).toBe(unknownReason)
  expect(
    explainMove(start, "9i9h", "1a1b", "9h9g", "1b1a", "9g9f").reason,
  ).toBe(unknownReason)
})

test("手番を渡した場合の駒取りがまだ可能なら、防いだとは言わない", () => {
  const start = "8k/9/9/4p4/4S4/9/9/9/K8 b - 1"
  expect(blockedThreat(start, "5e4f", "5d5e")).toContain("５五の銀")
  expect(blockedThreat(start, "9i9h", "5d5e")).toBeUndefined()
  expect(
    blockedThreat("8k/9/9/9/9/9/9/p8/K8 b - 1", "9i8i", "9h9i+"),
  ).toBeUndefined()
})

test("相手の一手詰めと成り込みは同じ手を再現して確認する", () => {
  const mate = "k8/9/9/9/9/9/4p4/9/4K4 b Sg 1"
  expect(blockedThreat(mate, "S*4i", "G*5h")).toContain("一手詰め")
  expect(blockedThreat(mate, "S*1i", "G*5h")).toBeUndefined()
  const promotion = "8k/9/9/9/4r4/9/9/9/K8 b G 1"
  expect(blockedThreat(promotion, "G*5f", "5e5g+")).toContain("成り込み")
  expect(blockedThreat(promotion, "G*4f", "5e5g+")).toBeUndefined()
})

test("読み筋の王手と詰みを区別する", () => {
  const setup = "4k4/9/9/3N5/4G4/9/9/9/K8 b 2p 1"
  expect(
    explainMove(setup, "5e5d", "P*1d", "5d5c", "P*2d", "5c5b").purpose,
  ).toBe("詰み筋")
  expect(
    explainMove(
      setup.replace("3N5", "9"),
      "5e5d",
      "P*1d",
      "5d5c",
      "P*2d",
      "5c5b",
    ).purpose,
  ).toBe("王手を狙う")
})

test("飛車先を角で受けるには、相手の飛車の利きが歩まで届くことが必要", () => {
  const start = "1r2k4/9/9/9/1p7/9/1P7/1B7/K8 b - 1"
  expect(explainMove(start, "8h7g").reason).toContain("８六を押さえ")
  expect(explainMove(start.replace("1r2k4", "4k4"), "8h7g").purpose).not.toBe(
    "飛車先を受ける",
  )
})

test("初手の駒を取られた後、取り返した別の駒を追跡しない", () => {
  const start = "8k/9/4r4/9/3SS4/9/9/9/K8 b - 1"
  const result = summarize(
    ["info depth 8 score cp 10 pv 5e5d 5c5d 6e5d 1a1b 5d5c+"],
    "5e5d",
    start,
    1,
  )
  expect(result.candidates[0].reason).not.toContain("5手目")
})
