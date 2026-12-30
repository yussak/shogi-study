import { Position, Square } from "tsshogi"

export function legalMoves(p: Position, limit = Infinity) {
  const inHand = p
    .hand(p.color)
    .counts.filter((c) => c.count > 0)
    .map((c) => c.type)
  const moves: string[] = []
  for (const from of [...p.board.listSquaresByColor(p.color), ...inHand]) {
    for (const to of Square.all) {
      const move = p.createMove(from, to)
      if (!move) continue
      if (p.isValidMove(move)) moves.push(move.usi)
      if (moves.length === limit) return moves
      if (from instanceof Square && p.isValidMove(move.withPromote()))
        moves.push(move.withPromote().usi)
      if (moves.length === limit) return moves
    }
  }
  return moves
}
