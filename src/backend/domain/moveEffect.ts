import {
  Color,
  type Piece,
  PieceType,
  Position,
  Square,
  pieceTypeToStringForMove as name,
} from "tsshogi"
import { label } from "../../shared/moveIntent.ts"

const MAX_DROP_TARGETS = 4

// 狙いが読めない場合は、移動した駒の利きや空いた地点に限って説明する。
export function moveEffect(
  before: Position,
  after: Position,
  from: Square | PieceType,
  to: Square,
) {
  const piece = after.board.at(to)!
  const side = piece.color
  const reaches = (square: Square) => attacks(after, to, square)
  if (!(from instanceof Square)) return describeDrop(after, to, piece, reaches)

  const ahead = new Square(to.file, to.rank + (side === Color.BLACK ? -1 : 1))
  if (piece.type === PieceType.PAWN && ahead.valid)
    return describePawnMove(after, side, from, to, ahead)

  if (piece.type === PieceType.LANCE && from.rank === (side === Color.BLACK ? 9 : 1)) {
    const advance = describeLanceAdvance(after, side, from, to, ahead)
    if (advance) return advance
  }

  // 玉が失った利きや香の射程より、新しく利く地点を優先する。
  const reachedBefore = (square: Square) => attacks(before, from, square)
  const target = newAttackTarget(from, ahead, reaches, reachedBefore)
  if (target) return `${label(to)}の${name(piece.type)}が、新たに${label(target)}に利きます。`

  if (piece.type === PieceType.KING) return describeLostKingAttacks(to, reaches, reachedBefore)
  if (piece.type === PieceType.LANCE) return describeLanceRange(after, side, from, to, reaches)
}

function relativeSquare(side: Color, file: number, rank: number) {
  const square = new Square(file, rank)
  return side === Color.BLACK ? square : square.opposite
}

function attacks(position: Position, from: Square, to: Square) {
  return position.listAttackers(to).some((attacker) => attacker.equals(from))
}

type Reaches = (square: Square) => boolean

function describeDrop(after: Position, to: Square, piece: Piece, reaches: Reaches) {
  const squares = Square.all.filter(reaches)
  const occupied = squares.filter((s) => after.board.at(s))
  const targets = occupied.length ? occupied : squares
  if (!targets.length) return
  const points = targets.slice(0, MAX_DROP_TARGETS).map((s) => {
    const target = after.board.at(s)
    if (!target) return label(s)
    const owner = target.color === piece.color ? "自分" : "相手"
    return owner + "の" + label(s) + "の" + name(target.type)
  })
  return `${label(to)}に打った${name(piece.type)}が${points.join("・")}に利きます。`
}

function describePawnMove(after: Position, side: Color, from: Square, to: Square, ahead: Square) {
  const fact = `${label(to)}の歩が${label(ahead)}に利きます。`
  if (ahead.file === 5 && ahead.rank === 5 && !after.board.at(ahead)) {
    const rook = relativeSquare(side, 2, 8)
    const center = relativeSquare(side, 5, 8)
    if (canSwingToCenter(after, side, rook, center))
      return (
        fact +
        `今の配置なら、${label(rook)}の飛車を${label(center)}に回り、中央の歩を支える中飛車も選べます。`
      )
  }
  return fact + `${label(from)}が空きました。`
}

function canSwingToCenter(after: Position, side: Color, rook: Square, center: Square) {
  if (after.board.at(rook)?.type !== PieceType.ROOK || after.board.at(center)) return false
  if (after.board.hasPower(center, after.color)) return false
  return canMoveAgain(after, side, rook, center)
}

function canMoveAgain(after: Position, side: Color, from: Square, to: Square) {
  const next = after.clone()
  next.setColor(side)
  const move = next.createMove(from, to)
  return !!move && next.isValidMove(move)
}

function describeLanceAdvance(
  after: Position,
  side: Color,
  from: Square,
  to: Square,
  ahead: Square,
) {
  if (from.file === 1 || from.file === 9) {
    const bishop = new Square(from.file === 1 ? 2 : 8, to.rank)
    const piece = after.board.at(bishop)
    if (
      piece?.type === PieceType.BISHOP &&
      piece.color === side &&
      canMoveAgain(after, side, bishop, from)
    )
      return `${label(to)}に香を上げ、${label(bishop)}の角が引ける${label(from)}を空けます。`
  }
  const supported = ahead.valid ? after.board.at(ahead) : undefined
  if (supported?.color === side)
    return `${label(from)}を空け、${label(to)}の香で引き続き${label(ahead)}の${name(supported.type)}を支えます。`
}

function newAttackTarget(from: Square, ahead: Square, reaches: Reaches, reachedBefore: Reaches) {
  const isNew = (s: Square) => !s.equals(from) && reaches(s) && !reachedBefore(s)
  return ahead.valid && isNew(ahead) ? ahead : Square.all.find(isNew)
}

function describeLostKingAttacks(to: Square, reaches: Reaches, reachedBefore: Reaches) {
  const lost = Square.all.filter((s) => !s.equals(to) && !reaches(s) && reachedBefore(s))
  if (lost.length)
    return `${label(to)}に玉を移すと、${lost.map(label).join("・")}には玉の利きが届かなくなります。`
}

function describeLanceRange(
  after: Position,
  side: Color,
  from: Square,
  to: Square,
  reaches: Reaches,
) {
  const lastRank = side === Color.BLACK ? 1 : 9
  const end = Square.all.find((s) => reaches(s) && (after.board.at(s) || s.rank === lastRank))
  if (end)
    return `${label(from)}を空けて${label(to)}に香を進めます。香の利きは${label(end)}まで届きます。`
}
