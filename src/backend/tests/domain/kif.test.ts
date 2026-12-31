import { expect, test } from "vitest"
import { Position } from "tsshogi"
import { legalMoves, studyMoves, studyPosition } from "../../domain/kif.ts"

test("forced promotion, double pawn, and dead drops", () => {
  const sfen = "8k/4P4/9/9/9/9/9/9/K8 b P 1"
  const legal = legalMoves(Position.newBySFEN(sfen)!)
  expect(legal).toContain("5b5a+")
  expect(legal).not.toContain("5b5a")
  expect(legal).not.toContain("P*5e")
  expect(legal).not.toContain("P*4a")
  expect(legal).toContain("P*4e")
  expect(() => studyPosition(sfen, ["P*5e"], 0)).toThrow()
})

test("drops use the selected hand, and a checked king must respond", () => {
  const sfen = "8k/9/9/9/9/9/9/9/K8 b Pp 1"
  const p = Position.newBySFEN(sfen)!
  expect(studyMoves(p)).toEqual(expect.arrayContaining(["P*5e", "!P*5e"]))
  expect(studyPosition(sfen, ["!P*5e"], 0).sfen).toContain(" b P ")
  expect(studyPosition(sfen, ["P*5e"], 0).sfen).toContain(" w p ")
  const check = "8k/8R/9/9/9/9/9/9/K8 w - 1"
  expect(studyMoves(Position.newBySFEN(check)!)).toEqual(
    legalMoves(Position.newBySFEN(check)!),
  )
  expect(() => studyPosition(check, ["!1b1a"], 0)).toThrow()
  expect(() => studyPosition(check, [], 0, true)).toThrow()
})

test("restart the engine history at the last turn change", () => {
  const start = new Position()
  for (const move of ["7g7f", "3c3d"])
    start.doMove(start.createMoveByUSI(move)!)
  const moves = ["!8c8d", "!8d8e", "2g2f"]
  const replay = studyPosition(start.getSFEN(3), moves, 2)
  expect(replay.engineMoves).toEqual(["8d8e", "2g2f"])
  expect(replay.engineStart).toContain(" w ")
})
