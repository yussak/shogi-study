import { Color, PieceType, Position, Square, pieceTypeToStringForMove as name } from "tsshogi"
import { label } from "../../shared/moveIntent.ts"
import { attacks } from "./attacks.ts"
import { adjacent, forwardSquare } from "./coordinates.ts"

// 既存の戦術的な説明がない場合だけ、着手前後の盤面で確認できる変化を示す。
export function quietMove(before: Position, after: Position, from: Square | PieceType, to: Square) {
  const side = before.color
  const enemy = after.color
  const piece = after.board.at(to)!
  const moved = piece.type === PieceType.ROOK ? "飛車" : name(piece.type)
  const own = after.board.listSquaresByColor(side)
  const support = after.listAttackers(to).filter((s) => after.board.at(s)?.color === side)
  const king = after.board.findKing(side)
  if (
    from instanceof Square &&
    before.board.at(from)?.type === piece.type &&
    before.board.hasPower(from, enemy) &&
    !after.board.hasPower(to, enemy)
  ) {
    const attacker = before.listAttackers(from).find((s) => before.board.at(s)?.color === enemy)
    if (attacker)
      return {
        purpose: moved + "を逃がす",
        reason: `${label(attacker)}の${name(before.board.at(attacker)!.type)}が利く${label(from)}から、${moved}を${label(to)}に逃がします。`,
      }
  }
  if (from instanceof Square && piece.type === PieceType.PAWN) {
    const pawn = pawnIntent(before, after, from, to, support)
    if (pawn) return pawn
  }
  if (king) {
    const guards = (pos: Position, k: Square) =>
      pos.board
        .listSquaresByColor(side)
        .filter(
          (s) =>
            adjacent(s, k) && [PieceType.GOLD, PieceType.SILVER].includes(pos.board.at(s)!.type),
        )
    const oldKing = before.board.findKing(side)
    const now = guards(after, king)
    if (oldKing && piece.type === PieceType.KING) {
      const newGuard = now.find((s) => !adjacent(s, oldKing) && attacks(after, s, king))
      if (newGuard)
        return {
          purpose: "金銀の利きに入る",
          reason: `${label(newGuard)}の${name(after.board.at(newGuard)!.type)}が利く${label(king)}に玉を移します。`,
        }
      // 同じ金銀のそばでも、玉がその真後ろに回ると囲いの形が変わる。
      const front = now.find((s) => s.equals(forwardSquare(side, king)))
      if (
        front &&
        !before.checked &&
        !after.checked &&
        Math.abs(king.file - 5) > Math.abs(oldKing.file - 5) &&
        (side === Color.BLACK ? king.rank >= 8 : king.rank <= 2) &&
        support.some((s) => now.some((g) => g.equals(s)))
      ) {
        return {
          purpose: "玉を囲う",
          reason: `${label(front)}の${name(after.board.at(front)!.type)}の後ろに玉を移し、${label(king)}で囲いを整えます。`,
        }
      }
    } else if (oldKing && now.length > guards(before, oldKing).length) {
      return {
        purpose: "玉に金銀を寄せる",
        reason: `${label(king)}の玉の隣に${moved}を${from instanceof Square ? "寄せ" : "打ち"}、玉に隣接する金銀を${now.length}枚に増やします。`,
      }
    }
  }
  if (piece.type === PieceType.KING) return

  const defense = defendRookPawn(before, after, from, to, moved)
  if (defense) return defense
  if (from instanceof Square) {
    const opened = openedLine(before, after, from)
    if (opened) return opened
  }
  const supported = own.find(
    (s) =>
      !s.equals(to) &&
      ![PieceType.KING, PieceType.PAWN].includes(after.board.at(s)!.type) &&
      !before.board.hasPower(s, side) &&
      attacks(after, to, s),
  )
  if (supported)
    return {
      purpose: "駒にひもを付ける",
      reason: `${label(to)}の${moved}が${label(supported)}の${name(after.board.at(supported)!.type)}を新たに守ります。`,
    }
}

function openedLine(before: Position, after: Position, from: Square) {
  const side = before.color
  const enemy = after.color
  const rays = before
    .listAttackers(from)
    .filter(
      (s) =>
        before.board.at(s)?.color === side &&
        [PieceType.BISHOP, PieceType.ROOK].includes(before.board.at(s)!.type),
    )
  for (const s of rays) {
    const major = after.board.at(s)!.type === PieceType.BISHOP ? "角" : "飛車"
    const opened = Square.all.filter(
      (target) => attacks(after, s, target) && !attacks(before, s, target),
    )
    const target = opened.find((t) => after.board.at(t)?.color === enemy)
    if (target)
      return {
        purpose: major + "の利きを通す",
        reason: `${label(from)}を空け、${label(s)}の${major}の利きが${label(target)}の${name(after.board.at(target)!.type)}に届きます。`,
      }
    const spaces = opened.filter((t) => !after.board.at(t))
    if (spaces.length >= 2)
      return {
        purpose: major + "の利きを通す",
        reason: `${label(from)}を空け、${label(s)}の${major}の利きをその先の${spaces.length}マスに広げます。`,
      }
  }
}

function pawnIntent(
  before: Position,
  after: Position,
  from: Square,
  to: Square,
  support: Square[],
) {
  const side = before.color
  const enemy = after.color
  const rook = support.find(
    (s) =>
      s.file === to.file &&
      after.board.at(s)?.type === PieceType.ROOK &&
      (s.rank - from.rank) * (from.rank - to.rank) > 0,
  )
  if (rook)
    return {
      purpose: "飛車先を伸ばす",
      reason: `${label(rook)}の飛車の前の歩を進め、飛車の利きを${label(to)}まで伸ばします。`,
    }
  if (to.file === 1 || to.file === 9) {
    const lance = support.find(
      (s) => s.file === to.file && after.board.at(s)?.type === PieceType.LANCE,
    )
    if (lance)
      return {
        purpose: "端歩を突く",
        reason: `端歩を突き、${label(lance)}の香の利きを${label(to)}まで伸ばします。`,
      }
  }
  if (!before.checked && !after.checked) {
    const bishops = before
      .listAttackers(to)
      .filter((s) => before.board.at(s)?.type === PieceType.BISHOP)
    const ours = bishops.find((s) => before.board.at(s)?.color === side)
    const theirs = bishops.find((s) => before.board.at(s)?.color === enemy)
    if (ours && theirs && attacks(before, theirs, ours) && !attacks(after, theirs, ours)) {
      return {
        purpose: "角道を閉じる",
        reason: `${label(to)}に歩を突いて、${label(ours)}の角と${label(theirs)}の角の間を遮り、角交換を避けます。`,
      }
    }
  }
}

function defendRookPawn(
  before: Position,
  after: Position,
  from: Square | PieceType,
  to: Square,
  moved: string,
) {
  const enemy = after.color
  // 飛車に支えられた相手の歩の直前に、新しく利きが届いた場合。
  for (const pawn of after.board.listSquaresByColor(enemy)) {
    if (after.board.at(pawn)!.type !== PieceType.PAWN) continue
    const front = forwardSquare(enemy, pawn)
    if (
      !front.valid ||
      after.board.at(front) ||
      (from instanceof Square && attacks(before, from, front))
    )
      continue
    if (!attacks(after, to, front)) continue
    if (
      after
        .listAttackers(pawn)
        .some(
          (s) =>
            s.file === pawn.file &&
            (pawn.rank - s.rank) * (front.rank - pawn.rank) > 0 &&
            after.board.at(s)?.color === enemy &&
            after.board.at(s)?.type === PieceType.ROOK,
        )
    )
      return {
        purpose: "飛車先を受ける",
        reason: `${label(to)}の${moved}で${label(front)}を押さえ、相手の飛車先の歩が進むのに備えます。`,
      }
  }
}
