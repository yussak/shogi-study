import { Position } from "tsshogi"
import { expect, test } from "vitest"
import { legalMoves } from "../../shared/legalMoves.ts"
import { unknownReason } from "../../shared/moveIntent.ts"
import { hint } from "./hints.ts"
import { describePosition, loadGame } from "../services/game.ts"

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
