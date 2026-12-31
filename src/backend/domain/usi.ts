import type { Position } from "tsshogi"

export function requireLegalMove(position: Position, usi: string, message: string) {
  const move = position.createMoveByUSI(usi)
  if (!move || move.usi !== usi || !position.isValidMove(move)) throw Error(message)
  return move
}
