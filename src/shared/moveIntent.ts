import {
  Position,
  Square,
  reverseColor,
  formatMove,
  pieceTypeToStringForMove as name,
} from "tsshogi"
import { legalMoves } from "./legalMoves.ts"

export const unknownReason = "この手の狙いは特定できませんでした。"

export function label(s: Square) {
  return "０１２３４５６７８９".charAt(s.file) + "〇一二三四五六七八九".charAt(s.rank)
}

// 「形勢の理由を見る」で取得済みの手番反転時の第1候補を着手前後で比較する。
// 応手が変わっただけでは防いだと判定しない。
export function blockedThreat(sfen: string, move: string, threat: string) {
  const after = Position.newBySFEN(sfen)
  if (!after || after.checked) return
  const before = after.clone()
  before.setColor(reverseColor(before.color))
  const attack = before.createMoveByUSI(threat)
  const defense = after.createMoveByUSI(move)
  if (
    !attack ||
    !before.isValidMove(attack) ||
    !defense ||
    !after.doMove(defense) ||
    after.checked
  )
    return
  const notation = formatMove(before, attack)
  const target = label(attack.to)
  before.doMove(attack)
  const retry = after.createMoveByUSI(threat)
  const possible = retry && after.isValidMove(retry)
  if (before.checked && !legalMoves(before, 1).length) {
    if (
      possible &&
      after.doMove(retry) &&
      after.checked &&
      !legalMoves(after, 1).length
    )
      return
    return (
      "相手に手番を渡すと" +
      notation +
      "で詰みます。この手でその一手詰めを防ぎます。"
    )
  }
  if (attack.capturedPieceType && (!possible || !retry.capturedPieceType))
    return (
      "相手の" +
      notation +
      "で" +
      target +
      "の" +
      name(attack.capturedPieceType) +
      "を取られるのを防ぎます。"
    )
  if (attack.promote && !possible)
    return "相手の" + notation + "という成り込みを防ぎます。"
}
