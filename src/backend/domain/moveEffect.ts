import { type PieceType, Position, Square, pieceTypeToStringForMove as name } from "tsshogi"
import { label } from "../../shared/moveIntent.ts"

// 狙いが読めない場合は、移動した駒の利きや空いた地点に限って説明する。
export function moveEffect(before: Position, after: Position, from: Square | PieceType, to: Square) {
  const piece = after.board.at(to)!
  const side = piece.color
  const forward = side === "black" ? -1 : 1
  const ahead = new Square(to.file, to.rank + forward)
  const reaches = (s: Square) => after.listAttackers(s).some((a) => a.equals(to))
  if (!(from instanceof Square)) {
    // 打った駒の利きだけを拾う。遠くのマスでも途中に駒があれば含めない。
    const squares = Square.all.filter(reaches)
    const occupied = squares.filter((s) => after.board.at(s))
    const targets = occupied.length ? occupied : squares
    if (!targets.length) return
    const points = targets.slice(0, 4).map((s) => {
      const target = after.board.at(s)
      if (!target) return label(s)
      const owner = target.color === side ? "自分" : "相手"
      return owner + "の" + label(s) + "の" + name(target.type)
    })
    return `${label(to)}に打った${name(piece.type)}が${points.join("・")}に利きます。`
  }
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
    reaches(s) &&
    !before.listAttackers(s).some((a) => a.equals(from))
  const target = ahead.valid && coversNewSquare(ahead) ? ahead : Square.all.find(coversNewSquare)
  if (target)
    return `${label(to)}の${name(piece.type)}が、新たに${label(target)}に利きます。`
  if (piece.type === "king") {
    const lost = Square.all.filter((s) =>
      !s.equals(to) && !reaches(s) && before.listAttackers(s).some((a) => a.equals(from)),
    )
    if (lost.length)
      return `${label(to)}に玉を移すと、${lost.map(label).join("・")}には玉の利きが届かなくなります。`
  }
  if (piece.type === "lance") {
    const ray = Square.all.filter(reaches)
    const end = ray.find((s) => after.board.at(s) || s.rank === (forward === -1 ? 1 : 9))
    if (end)
      return `${label(from)}を空けて${label(to)}に香を進めます。香の利きは${label(end)}まで届きます。`
  }
}
