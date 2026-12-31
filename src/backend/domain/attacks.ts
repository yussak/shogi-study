import type { Position, Square } from "tsshogi"

export function attacks(position: Position, from: Square, to: Square) {
  return position.listAttackers(to).some((attacker) => attacker.equals(from))
}
