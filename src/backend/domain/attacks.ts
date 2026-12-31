import type { Position, Square } from "tsshogi"

export function attacks(position: Position, from: Square, to: Square) {
  return position.listAttackers(to).some((attacker) => attacker.equals(from))
}

// 成らないと動けない場合も含めて、手番側の合法手か調べる。
export function canMove(p: Position, from: Square, to: Square) {
  const move = p.createMove(from, to)
  return !!move && (p.isValidMove(move) || p.isValidMove(move.withPromote()))
}
