import { Position, Square, pieceTypeToStringForMove as name } from "tsshogi"
import { label } from "../../shared/moveIntent.ts"

// 狙いが読めない場合は、移動した駒の利きや空いた地点に限って説明する。
export function moveEffect(before: Position, after: Position, from: Square, to: Square) {
  const piece = after.board.at(to)!
  const side = piece.color
  const forward = side === "black" ? -1 : 1
  const ahead = new Square(to.file, to.rank + forward)
  if (piece.type === "pawn" && ahead.valid) {
    const fact = `${label(to)}の歩が${label(ahead)}に利きます。`
    if (to.file === 5 && ahead.rank === 5 && !after.board.at(ahead)) {
      const next = after.clone()
      next.setColor(side)
      const home = side === "black" ? 8 : 2
      const rook = new Square(side === "black" ? 2 : 8, home)
      const center = new Square(5, home)
      const swing = next.createMove(rook, center)
      if (
        next.board.at(rook)?.type === "rook" &&
        !next.board.at(center) &&
        !next.board.hasPower(center, after.color) &&
        swing && next.isValidMove(swing)
      )
        return fact + `今の配置なら、${label(rook)}の飛車を${label(center)}に回り、中央の歩を支える中飛車も選べます。`
    }
    return fact + `${label(from)}が空きました。`
  }
  if (piece.type === "lance" && from.rank === (forward === -1 ? 9 : 1)) {
    const bishop = new Square(from.file === 1 ? 2 : 8, to.rank)
    const next = after.clone()
    next.setColor(side)
    const retreat = next.createMove(bishop, from)
    if (
      (from.file === 1 || from.file === 9) &&
      after.board.at(bishop)?.type === "bishop" &&
      after.board.at(bishop)?.color === side &&
      retreat && next.isValidMove(retreat)
    )
      return `${label(to)}に香を上げ、${label(bishop)}の角が引ける${label(from)}を空けます。`
    if (ahead.valid && after.board.at(ahead)?.color === side)
      return `${label(from)}を空け、${label(to)}の香で引き続き${label(ahead)}の${name(after.board.at(ahead)!.type)}を支えます。`
  }
  const coversNewSquare = (s: Square) =>
    !s.equals(from) &&
    after.listAttackers(s).some((a) => a.equals(to)) &&
    !before.listAttackers(s).some((a) => a.equals(from))
  const target = ahead.valid && coversNewSquare(ahead) ? ahead : Square.all.find(coversNewSquare)
  if (target)
    return `${label(to)}の${name(piece.type)}が、新たに${label(target)}に利きます。`
}
