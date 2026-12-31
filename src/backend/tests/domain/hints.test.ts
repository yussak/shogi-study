import { requiredAt } from "../../../shared/arrays.ts"
import { expect, test } from "vitest"
import { Position } from "tsshogi"
import { blockedThreat, unknownReason } from "../../../shared/moveIntent.ts"
import { summarize } from "../../infrastructure/engine/analysis.ts"
import { explainMove } from "../../domain/hints.ts"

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
  const blocked = explainMove("8k/9/9/9/9/9/7P1/7S1/K6R1 b - 1", "2g2f")
  expect(blocked.reason).toContain("２八の銀")
  expect(blocked.reason).not.toContain("飛車")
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

test("銀の進出先は歩の位置と読み筋に合わせて説明する", () => {
  const p = new Position()
  expect(explainMove(p.sfen, "3i3h").reason).toContain("２七の歩")
  for (const move of ["2g2f", "8c8d"]) p.doMove(p.createMoveByUSI(move)!)
  expect(explainMove(p.sfen, "3i3h").reason).toContain("今の配置なら次に２七")
  expect(explainMove(p.sfen.replace(" b ", " w "), "7a7b").reason).toContain(
    "次に８三",
  )
  const result = summarize(
    [
      "info depth 8 multipv 1 score cp 20 pv 3i3h 8d8e 3h2g",
      "info depth 8 multipv 2 score cp 10 pv 7g7f 8d8e 3i3h",
    ],
    "3i3h",
    p.sfen,
    2,
  )
  expect(result.candidates[0].reason).toContain(
    "3手目に３八の銀が２七に進みます。第2候補",
  )
})

test("同じ手数で攻撃できる駒を比較し、短い読み筋では比較を省く", () => {
  const start = "8k/9/9/9/2p6/9/9/5S3/K8 b - 1"
  const reason = (pv: string) =>
    summarize(
      [
        "info depth 8 multipv 1 score cp 30 pv 4h5g 1a1b 5g6f",
        "info depth 8 multipv 2 score cp 10 pv " + pv,
      ],
      "4h5g",
      start,
      2,
    ).candidates[0].reason
  expect(reason("4h3g 1a1b 3g2f")).toContain(
    "７五の歩に狙いを付けます。第2候補",
  )
  expect(reason("4h3g")).not.toContain("第2候補")
})

test("玉の隣にある歩の守りが増える手を説明する", () => {
  expect(
    explainMove("8k/9/9/9/9/9/9/4P1S2/4K4 b - 1", "3h4g").reason,
  ).toContain("５八を支えます")
})

test("金の後ろに玉を囲う", () => {
  const start =
    "ln4knl/1r3gg2/p3ppspp/2pps1p2/1p5P1/2PPSPP2/PPS1P3P/2GK3R1/LN3G1NL b Bb 31"
  expect(explainMove(start, "6h7i").reason).toContain("７八の金の後ろ")
})

test("向かい合った角の間に歩を突く", () => {
  const start =
    "lnsgkgsnl/1r5b1/p1pppp1pp/6p2/1p7/2P4P1/PPBPPPP1P/1S5R1/LN1GKGSNL w - 8"
  expect(explainMove(start, "4c4d").reason).toContain("角交換を避けます")
})

test("桂を跳ねて相手も狙う地点に利きを足す", () => {
  const start =
    "ln4knl/1r2g1g2/p3ppspp/2pps1p2/1p5P1/2PPSPP2/PPS1P3P/2GK3R1/LN3G1NL w Bb 30"
  expect(explainMove(start, "8a7c").reason).toContain(
    "６五に、６四の歩と７三の桂",
  )
})

test("突いた歩を取られた後の取り返しを追う", () => {
  const start =
    "l5knl/1r3gg2/2n1ppsp1/p1pps1p1p/1p5P1/P1PPSPP1P/1PS1P1N2/2GKG2R1/LN6L w Bb 38"
  const moves = "6d6e B*6d 8b8c 3g4e 3c4d 6f6e 5d6e".split(" ")
  expect(explainMove(start, requiredAt(moves, 0), ...moves.slice(1)).reason).toContain(
    "５四の銀で取り返します",
  )
  expect(
    explainMove(start, requiredAt(moves, 0), ...moves.slice(1, -1)).reason,
  ).not.toContain("５四の銀で取り返します")
})

test("9手目に空いた地点を使う金を追う", () => {
  const start =
    "ln4knl/1r2g1g2/p3ppspp/2pps1p2/1p5P1/2P1SPP2/PPSPP3P/2GK3R1/LN3G1NL b Bb 29"
  const moves = "6g6f 1c1d 1g1f 9c9d 9g9f 3a2b 4i5h 4c4d 5h6g".split(" ")
  expect(explainMove(start, requiredAt(moves, 0), ...moves.slice(1)).reason).toContain(
    "9手目に５八の金",
  )
  expect(
    explainMove(start, requiredAt(moves, 0), ...moves.slice(1, -1)).reason,
  ).not.toContain("9手目に５八の金")
})

test("歩と金が同じ形になる別の読み筋が2つある場合だけ共通の駒組みを示す", () => {
  const start =
    "lnsgk2nl/1r4g2/p1ppppspp/6p2/1p7/2P4P1/PPSPPPP1P/7R1/LN1GKGSNL b Bb 13"
  const reason = (last: string) =>
    summarize(
      [
        "info depth 8 multipv 1 score cp 30 pv 3i4h 5a4b 5i6h 6c6d 6i7h 7a7b 4g4f 7c7d 6g6f",
        "info depth 8 multipv 2 score cp 20 pv " + last,
        "info depth 8 multipv 3 score cp 10 pv 6g6f 7a7b 6i7h",
      ],
      "3i4h",
      start,
      3,
    ).candidates[2]?.reason
  expect(reason("6i7h 7a7b 4g4f 7c7d 3i4h 8a7c 4h4g 5a4b 6g6f")).toContain(
    "６七を７八の金で支える",
  )
  expect(reason("4g4f 7a7b 6g6f")).toBe(unknownReason)
  expect(reason("6i7h 7a7b")).toBe(unknownReason)
})

test("先後どちらも歩を進められる空きマスを示す", () => {
  const start =
    "ln1gk2nl/1r1s2g2/p1p1ppspp/3p2p2/1p5P1/2P2P3/PPSPP1P1P/7R1/LN1GKGSNL b Bb 17"
  expect(explainMove(start, "6g6f").reason).toContain(
    "６四の歩も利いている６五",
  )
  expect(explainMove("8k/9/5p3/9/9/5P3/9/9/K8 w - 1", "4c4d").reason).toContain(
    "４六の歩も利いている４五",
  )
  expect(explainMove("8k/9/5p3/9/9/4P4/9/9/K8 w - 1", "4c4d").reason).toBe(
    unknownReason,
  )
})
