import { Position } from "tsshogi"
import { expect, test } from "vitest"
import { moveEffect } from "../../domain/moveEffect.ts"

const root = new Position().sfen

function effect(usi: string, sfen = root) {
  const before = Position.newBySFEN(sfen)!
  const move = before.createMoveByUSI(usi)!
  const after = before.clone()
  expect(after.doMove(move)).toBe(true)
  return moveEffect(before, after, move.from, move.to)
}

test("先手の中飛車", () => {
  const result = effect("5g5f")
  expect(result).toBe(
    "５六の歩が５五に利きます。今の配置なら、２八の飛車を５八に回り、中央の歩を支える中飛車も選べます。",
  )
})

test("後手の中飛車", () => {
  const result = effect("5c5d", root.replace(" b ", " w "))
  expect(result).toBe(
    "５四の歩が５五に利きます。今の配置なら、８二の飛車を５二に回り、中央の歩を支える中飛車も選べます。",
  )
})

test("飛車の移動経路が塞がっている", () => {
  const result = effect("5g5f", root.replace("1B5R1", "1B3G1R1"))
  expect(result).toBe("５六の歩が５五に利きます。５七が空きました。")
})

test("角の退路を空ける", () => {
  const result = effect("9i9h")
  expect(result).toBe("９八に香を上げ、８八の角が引ける９九を空けます。")
})

test("歩を支える香", () => {
  const result = effect("1i1h")
  expect(result).toBe("１九を空け、１八の香で引き続き１七の歩を支えます。")
})

test("香の利きの終点", () => {
  const result = effect("1h1g", "k8/9/9/9/8p/9/9/8L/K8 b - 1")
  expect(result).toBe("１八を空けて１七に香を進めます。香の利きは１五まで届きます。")
})

test("遮る駒の先を含めない", () => {
  const result = effect("R*5e", "k8/4g4/4p4/9/6P2/9/9/9/K8 b R 1")
  expect(result).toBe("５五に打った飛が相手の５三の歩・自分の３五の歩に利きます。")
})

test("空きマスは最大4地点", () => {
  const result = effect("G*5e", "k8/9/9/9/9/9/9/9/K8 b G 1")
  expect(result).toBe("５五に打った金が６四・５四・４四・６五に利きます。")
})

test("玉の新しい利きを優先する", () => {
  const result = effect("5i5h")
  expect(result).toBe("５八の玉が、新たに５七に利きます。")
})

test("玉が失った利き", () => {
  const result = effect("5b5a", "9/4K4/9/9/9/9/9/9/k8 b - 1")
  expect(result).toBe("５一に玉を移すと、６三・５三・４三には玉の利きが届かなくなります。")
})

test("説明がない場合", () => {
  const result = effect("2b1a", "k8/7B1/9/9/9/9/9/9/K8 b - 1")
  expect(result).toBeUndefined()
})
