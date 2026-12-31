import { Position } from "tsshogi"
import { test, expect } from "vitest"
import { outlookFacts, lineEvidence } from "../../domain/outlook.ts"

const fixture = "6g1k/7p1/6S1p/9/4+B4/9/pp7/1G5+r1/K8 b Gs 1"

test("駒の合計と玉の安全を分け、第1候補と異なる方針を選ぶ", () => {
  const p = Position.newBySFEN(fixture)!
  const before = p.sfen
  const facts = outlookFacts(p, ["5e2h","3c2b","3c2b+"])
  expect(facts.black.material).toBe(facts.white.material)
  expect(facts.black.hand).toBe("金")
  expect(facts.black.attackers).toContain("２八龍")
  expect(facts.black.escapes).toBe(1)
  expect(facts.white.escapes).toBe(2)
  expect(facts.plans.map(x => x.kind)).toEqual(["受け","攻め"])
  expect(facts.plans[0]?.move).toBe("5e2h")
  expect(p.sfen).toBe(before)
})

test("王手と駒取りは実際に読み筋を再生して検出する", () => {
  const p = Position.newBySFEN(fixture)!
  const events = lineEvidence(p, ["5e2h", "8g8h+"])
  expect(events[0]).toMatchObject({ side: "black", capture: "龍" })
  expect(events[1]).toMatchObject({ side: "white", capture: "金", check: true })
  expect(() => lineEvidence(p, ["5e5e"])).toThrow()
  p.doMove(p.createMoveByUSI("5e4d")!)
  p.doMove(p.createMoveByUSI("S*9h")!)
  expect(outlookFacts(p, ["8h9h"]).checked).toBe(true)
})
