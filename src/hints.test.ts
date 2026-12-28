import { expect, test } from "vitest"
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
