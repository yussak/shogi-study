import type { Game, PositionResult } from "../../shared/types/contracts.ts"
import { Position } from "tsshogi"
import { positionNotes } from "../domain/positionNotes.ts"
import { hint } from "../domain/hints.ts"
import { readGame, studyMoves, studyPosition } from "../domain/kif.ts"

export type Study = {
  game: Game
  ply: number
  branch: ReturnType<typeof studyPosition>
}

export function loadGame(
  kif: string,
  ply?: number,
  variation: unknown = [],
  otherTurn = false,
): Game | Study | { error: string } {
  let game: Game
  try {
    game = readGame(kif)
  } catch {
    return {
      error:
        "棋譜を読み込めません。盤面図と手順を含むKIF本譜を確認してください。",
    }
  }
  if (ply === undefined) return game
  if (!Number.isInteger(ply) || !game.frames[ply])
    return { error: "手数が範囲外です。" }
  try {
    const branch = studyPosition(
      game.frames[ply].sfen,
      variation,
      ply,
      otherTurn,
    )
    return { game, ply, branch }
  } catch {
    return { error: "この手は指せません。検討手順を確認してください。" }
  }
}

export function describePosition({ game, ply, branch }: Study): PositionResult {
  const legal = studyMoves(branch.position)
  const move = branch.history.at(-1) || game.frames[ply].move
  const previous = branch.history.length
    ? branch.previous
    : game.frames[ply - 1]?.sfen
  return {
    sfen: branch.sfen,
    labels: branch.labels,
    lastReason: move && previous ? hint(previous, move) : null,
    legal,
    notes: positionNotes(
      branch.position,
      Position.newBySFEN(game.frames[0].sfen)!,
      ply + branch.history.length,
      legal.some((move) => !move.startsWith("!")),
    ),
  }
}
