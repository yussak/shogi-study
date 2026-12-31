import { Position } from "tsshogi"
import { expect, test } from "vitest"
import { legalMoves } from "../../../shared/legalMoves.ts"
import { unknownReason } from "../../../shared/moveIntent.ts"
import { reviewLine } from "../../services/analysis.ts"
import { hint } from "../../domain/hints.ts"
import { describePosition, loadGame } from "../../services/game.ts"

const root = new Position().sfen

test("ぴよ将棋の中断局面で中央の歩の利きと飛車を回る選択肢を示す", () => {
  const game = loadGame(`手合割：平手
先手：Lv11 ひよ音 7級
後手：プレイヤー(R939)
手数----指手---------消費時間--
1 ５六歩(57)
*#定跡手
2 中断`, 1)
  if (!("branch" in game)) throw Error("棋譜を復元できません")
  const reason = describePosition(game).lastReason
  expect(reason).toContain("５五")
  expect(reason).toContain("５八")
  expect(hint(root.replace(" b ", " w "), "5c5d")).toContain("５二")
  expect(hint(root.replace("1B5R1", "1B3G1R1"), "5g5f")).not.toContain("中飛車")
})

test("初手と全応手で盤面の変化を説明できる", () => {
  const start = new Position()
  const moves = legalMoves(start)
  expect(moves).toHaveLength(30)
  let replies = 0
  const missing = []
  for (const first of moves) {
    if (hint(root, first) === unknownReason) missing.push(first)
    const p = start.clone()
    p.doMove(p.createMoveByUSI(first)!)
    for (const second of legalMoves(p)) {
      replies++
      if (hint(p.sfen, second) === unknownReason) missing.push(first + " " + second)
    }
  }
  expect(replies).toBe(900)
  expect(missing).toEqual([])
}, 30000)

test("香の移動、玉の前進、歩の利きを区別し、裏付けのない戦法を断定しない", () => {
  expect(hint(root, "9i9h")).toContain("９九")
  expect(hint(root, "5i5h")).toContain("５七")
  expect(hint(root, "4g4f")).toContain("４五")
  expect(hint("8k/9/9/9/9/9/4P4/9/K8 b - 1", "5g5f")).not.toContain("中飛車")
})

test("実戦手と検討手の応手をつなぎ、手番を変えた仮想の応手は除外する", () => {
  const start = "手合割：平手\n手数----指手---------消費時間--"
  const kif = start + "\n1 ５六歩(57)\n2 中断"
  for (const study of [loadGame(kif, 1), loadGame(start, 0, ["5g5f"])]) {
    if (!("branch" in study)) throw Error("棋譜を復元できません")
    expect(reviewLine(study, ["3c3d", "5f5e"])).toContain("５六の歩が５五")
    expect(reviewLine(study, ["8c8d", "7g7f"])).toBe(unknownReason)
  }
  const reversed = loadGame(kif, 1, [], true)
  if (!("branch" in reversed)) throw Error("棋譜を復元できません")
  expect(reviewLine(reversed, ["5f5e"])).toBeUndefined()
})

test.each([
  ['角換わり','7g7f 8c8d 2g2f 8d8e 8h7g 3c3d 7i8h 4a3b 7g2b+ 3a2b 8h7g 2b3c'],
  ['四間飛車','7g7f 3c3d 2g2f 4c4d 2f2e 2b3c 3i4h 8b4b 5i6h 5a6b 6h7h 6b7b'],
  ['中飛車','5g5f 3c3d 2h5h 8c8d 5f5e 8d8e 7g7f 6a5b 8h7g 5a4b'],
  ['相掛かり','2g2f 8c8d 2f2e 8d8e 6i7h 4a3b 2e2d 2c2d 2h2d P*2c']
])("%s の序盤例を一手ずつ確認する", (_, line) => {
  const p = new Position()
  for (const usi of line.split(" ")) {
    const before = p.sfen
    expect(p.doMove(p.createMoveByUSI(usi)!)).toBe(true)
    expect(hint(before, usi)).not.toBe(unknownReason)
  }
})

test("角を打った場合は利きの届く先を示し、移動元を仮定しない", () => {
  const sfen = "lnsgk2nl/1r4gs1/p1pppp1pp/6p2/1p7/2P4P1/PP1PPPP1P/1S5R1/LN1GKGSNL b Bb 1"
  const reason = hint(sfen, "B*8d")
  expect(reason).toContain("８四")
  expect(reason).toContain("相手の７三の歩")
  expect(reason).toContain("自分の５七の歩")
  expect(reason).not.toContain("６二")
  expect(reason).not.toContain("空き")
})

test("新しい利きがない玉と香の移動でも、失った利きを確認できる", () => {
  const king = "ln1g3nl/1r3kg2/p1p1ppspp/3ps1p2/1p5P1/2P1SP3/PPSPP1P1P/3K3R1/LN1G1G1NL w Bb 1"
  const lance = "l5knl/1r3gg2/2n1ppspp/p1pps1p2/1p5P1/P1PPSPP2/1PS1P1N1P/2GKG2R1/LN6L w Bb 1"
  expect(hint(king, "4b4a")).toContain("４三")
  expect(hint(lance, "9a9b")).toContain("９一")
})
