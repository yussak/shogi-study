import {
  type Move,
  Color,
  PieceType,
  unpromotedPieceType,
  Position,
  Square,
  pieceTypeToStringForMove as name,
} from "tsshogi"
import { type NonEmpty } from "../../shared/arrays.ts"
import { label, unknownReason } from "../../shared/moveIntent.ts"
import { legalMoves } from "../../shared/legalMoves.ts"
import { attacks, canMove } from "./attacks.ts"
import { relativeSquare, forwardSquare, adjacent } from "./coordinates.ts"
import { positionalIntent } from "./positionalIntent.ts"
import { moveEffect } from "./moveEffect.ts"
import { quietMove } from "./quietMove.ts"

export { label }

const MAX_CONTINUATION_MOVES = 8

// Explain observable changes, independently of the engine's score.
export function hint(sfen: string, usi: string) {
  const reason = explainMove(sfen, usi).reason
  if (reason !== unknownReason) return reason
  const before = Position.newBySFEN(sfen)!
  const move = before.createMoveByUSI(usi)!
  const after = before.clone()
  if (!after.doMove(move)) return reason
  return moveEffect(before, after, move.from, move.to) ?? reason
}

export function explainMove(sfen: string, usi: string, ...steps: string[]) {
  return explainLine(sfen, [usi, ...steps])
}

function openingIntent(before: Position, move: Move) {
  const side = before.color
  // Use coordinates relative to the mover so the patterns work on both sides.
  const sq = (file: number, rank: number) => relativeSquare(side, file, rank)
  const at = (f: number, r: number) => before.board.at(sq(f, r))
  const own = (f: number, r: number, piece: PieceType) =>
    at(f, r)?.color === side && at(f, r)?.type === piece
  const dest = (f: number, r: number) => move.to.equals(sq(f, r))
  const point = (f: number, r: number) => label(sq(f, r))
  if (
    move.pieceType === PieceType.GOLD &&
    dest(7, 8) &&
    own(8, 7, PieceType.PAWN) &&
    own(8, 8, PieceType.BISHOP)
  )
    return {
      purpose: "飛車先を受ける",
      reason:
        "金で" +
        point(8, 7) +
        "の歩と" +
        point(8, 8) +
        "の角を守ります。相手の飛車先からの攻めに備える手です。",
    }
  if (move.pieceType === PieceType.PAWN && dest(7, 6) && own(8, 8, PieceType.BISHOP) && !at(6, 6)) {
    const exchange =
      [5, 4, 3].every((i) => !at(i, i)) &&
      at(2, 2)?.type === PieceType.BISHOP &&
      at(2, 2)?.color !== side
    return {
      purpose: "角道を開く",
      reason:
        point(8, 8) +
        "の角の通り道を開きます。" +
        (exchange
          ? "相手の" + point(2, 2) + "の角まで利きが届き、双方が角交換を狙えます。"
          : "角が" + point(6, 6) + "まで動けるようになります。"),
    }
  }
  if (
    move.pieceType === PieceType.PAWN &&
    dest(2, 5) &&
    own(2, 8, PieceType.ROOK) &&
    !at(2, 7) &&
    !at(2, 4) &&
    at(2, 3)?.color !== side &&
    at(2, 3)?.type === PieceType.PAWN
  )
    return {
      purpose: "飛車先を伸ばす",
      reason:
        "飛車の前の歩を伸ばします。次に" +
        point(2, 4) +
        "歩とぶつけ、相手が歩で取れば飛車で取り返す狙いです。",
    }
}

function describeCheck(to: Square, moved: string, response: Move | null, continuation: string) {
  let reason = "王手で相手の応手を限定します。"
  if (response?.to.equals(to) && response.capturedPieceType)
    reason =
      "読み筋では、相手は" +
      name(response.pieceType) +
      "で" +
      label(to) +
      "の" +
      moved +
      "を取ります。"
  else if (response?.pieceType === PieceType.KING)
    reason = "読み筋では、王手で相手の玉を" + label(response.to) + "へ追います。"
  else if (response)
    reason =
      "読み筋では、相手は" + label(response.to) + name(response.pieceType) + "で王手をしのぎます。"
  return { purpose: "王手", reason: reason + continuation }
}

export function explainLine(
  sfen: string,
  pv: NonEmpty<string>,
  alternatives: { rank: number; pv: string[] }[] = [],
) {
  const steps = pv.slice(1, 1 + MAX_CONTINUATION_MOVES)
  const usi = pv[0]
  const [reply, follow] = steps
  const before = Position.newBySFEN(sfen)!
  const after = before.clone()
  const move = after.createMoveByUSI(usi)!
  const side = before.color
  after.doMove(move)
  if (!after.checked && !before.checked && !move.capturedPieceType && move.from instanceof Square) {
    const opening = openingIntent(before, move)
    if (opening) return opening
  }
  const enemy = after.color
  const king = after.board.findKing(enemy)
  const moved = name(after.board.at(move.to)!.type)
  const captured = move.capturedPieceType
  const gained = captured && unpromotedPieceType(captured)
  const response = reply ? after.createMoveByUSI(reply) : null
  const line = after.clone()
  const next = response && line.doMove(response) && follow ? line.createMoveByUSI(follow) : null
  const captureLine =
    next && next.capturedPieceType
      ? label(next.to) + "の" + name(next.capturedPieceType) + "を取れます。"
      : ""

  const continuation = captureLine ? "続いて" + captureLine : ""
  if (after.checked) return describeCheck(move.to, moved, response, continuation)

  const ring = king ? Square.all.filter((square) => adjacent(square, king)) : []
  const guards = (position: Position, from: Square) =>
    ring.filter((s) => attacks(position, from, s))
  const describe = (s: Square) => label(s) + "の" + name(after.board.at(s)!.type)
  const points = (squares: Square[]) => squares.map(label).join("・")
  const attack = after.clone()
  attack.setColor(side)
  const targets = after.board
    .listSquaresByColor(enemy)
    .filter(
      (s) =>
        canMove(attack, move.to, s) &&
        (!(move.from instanceof Square) || !canMove(before, move.from, s)),
    )
  const valuable = targets.filter((s) => after.board.at(s)!.type !== PieceType.PAWN)
  if (valuable.length >= 2)
    return {
      purpose: "両取り",
      reason: moved + "で" + valuable.slice(0, 2).map(describe).join("と") + "を同時に狙います。",
    }

  if (
    captured &&
    next?.pieceType === PieceType.KING &&
    next.capturedPieceType &&
    response?.capturedPieceType &&
    response.to.equals(next.to) &&
    attacks(before, move.to, next.to)
  ) {
    return {
      purpose: "玉で取り返す準備",
      reason:
        label(move.to) +
        "の" +
        name(captured) +
        "を取って" +
        label(next.to) +
        "への利きを消します。読み筋のように" +
        name(response.pieceType) +
        "で" +
        name(response.capturedPieceType) +
        "を取られても、玉で取り返せます。",
    }
  }
  if (gained && next && next.from === gained && !before.hand(side).count(gained))
    return {
      purpose: "取った" + name(gained) + "を活用",
      reason:
        label(move.to) +
        "の" +
        name(captured!) +
        "を取り、" +
        name(gained) +
        "を持ち駒にします。読み筋では次にその駒を" +
        label(next.to) +
        "に打ちます。",
    }

  if (captured) {
    const defended = guards(before, move.to).filter(
      (s) =>
        !after.listAttackers(s).some((a) => after.board.at(a)?.color === enemy && !a.equals(king!)),
    )
    if (defended.length)
      return {
        purpose: "玉の守りを崩す",
        reason:
          label(move.to) +
          "の" +
          name(captured) +
          "を取ると、相手の玉以外に" +
          points(defended) +
          "を守る駒がなくなります。",
      }
    if (captured === PieceType.PAWN) {
      const push = forwardSquare(enemy, move.to)
      const threat = before.clone()
      threat.setColor(enemy)
      const pawn = push.valid && threat.createMove(move.to, push)
      if (pawn && threat.isValidMove(pawn.withPromote()))
        return {
          purpose: "歩成を防ぐ",
          reason: label(move.to) + "の歩を先に取り、" + label(push) + "にと金を作らせません。",
        }
    }
  }
  for (const target of valuable) {
    const protectedSquares = guards(after, target)
    if (protectedSquares.length)
      return {
        purpose: "守りの" + name(after.board.at(target)!.type) + "を狙う",
        reason:
          "相手の玉のそばで" +
          points(protectedSquares) +
          "を守る" +
          describe(target) +
          "を狙います。",
      }
  }
  if (king) {
    const previous = before.clone()
    previous.setColor(enemy)
    const blocked = ring.filter(
      (s) =>
        canMove(previous, king, s) && !canMove(after, king, s) && after.board.hasPower(s, side),
    )
    if (blocked.length)
      return {
        purpose: "退路を狭める",
        reason: points(blocked) + "に利きが届き、相手の玉がそこへ逃げられなくなります。",
      }
  }
  if (move.pieceType === PieceType.PAWN && !move.promote) {
    const to = forwardSquare(side, move.to)
    const push = to.valid && attack.createMove(move.to, to)
    if (push && attack.isValidMove(push.withPromote()))
      return {
        purpose: "と金を狙う",
        reason:
          "この歩が残れば、次に" +
          label(to) +
          (push.capturedPieceType ? "の" + name(push.capturedPieceType) + "を取って" : "に進んで") +
          "と金を作れます。",
      }
  }
  const origin = move.from
  const ownKing = after.board.findKing(side)
  if (
    ownKing &&
    response?.capturedPieceType &&
    !response.to.equals(move.to) &&
    Math.abs(response.to.file - ownKing.file) <= 1 &&
    Math.abs(response.to.rank - ownKing.rank) <= 1 &&
    attacks(after, move.to, response.to) &&
    (!(origin instanceof Square) || !attacks(before, origin, response.to))
  ) {
    return {
      purpose: "玉の守りを厚くする",
      reason:
        "相手が狙う" +
        describe(response.to) +
        "に、" +
        label(move.to) +
        "の" +
        moved +
        "で守りを加えます。",
    }
  }
  const protectedPiece = after.board
    .listSquaresByColor(side)
    .find(
      (s) =>
        !s.equals(move.to) &&
        !before.board.hasPower(s, side) &&
        after.board.hasPower(s, side) &&
        after.board.hasPower(s, enemy),
    )
  if (protectedPiece)
    return {
      purpose: name(after.board.at(protectedPiece)!.type) + "を守る",
      reason: "相手が狙う" + describe(protectedPiece) + "に新しく守りが付きます。",
    }
  if (valuable[0])
    return {
      purpose: name(after.board.at(valuable[0])!.type) + "を狙う",
      reason:
        label(move.to) +
        "の" +
        moved +
        "で" +
        describe(valuable[0]) +
        "を攻めます。" +
        continuation,
    }
  if (
    move.promote &&
    (move.pieceType === PieceType.ROOK || move.pieceType === PieceType.BISHOP) &&
    (side === Color.BLACK ? move.to.rank <= 3 : move.to.rank >= 7)
  ) {
    return {
      purpose: "敵陣に侵入",
      reason:
        label(move.to) +
        "に" +
        moved +
        "を作り、" +
        (move.pieceType === PieceType.ROOK ? "斜め" : "縦横") +
        "にも一マス動けるようになります。" +
        continuation,
    }
  }
  if (captured && gained)
    return {
      purpose: "",
      reason:
        label(move.to) +
        "の" +
        name(captured) +
        "を取り、" +
        name(gained) +
        "を持ち駒にします。" +
        continuation,
    }
  const plan = reply && follow && followPiece(after, move.to, steps)
  if (plan) return plan
  if (continuation) return { purpose: "", reason: "読み筋では相手の応手の後、" + captureLine }
  return (
    quietMove(before, after, origin, move.to) ??
    (origin instanceof Square
      ? positionalIntent(before, after, origin, move.to, steps, alternatives)
      : undefined) ?? { purpose: "", reason: unknownReason }
  )
}

// 初手の駒を追跡する。途中で取られたら同じ地点の別の駒に結びつけない。
function followPiece(after: Position, start: Square, steps: string[]) {
  const line = after.clone()
  let at = start
  const piece = label(start) + "の" + name(after.board.at(start)!.type)
  for (const [i, usi] of steps.entries()) {
    const move = line.createMoveByUSI(usi)
    if (!move || !line.doMove(move)) break
    if (i % 2 === 0) {
      if (move.to.equals(at)) break
      continue
    }
    if (!(move.from instanceof Square) || !move.from.equals(at)) continue
    at = move.to
    const prefix = "読み筋では" + (i + 2) + "手目に、" + piece + "が"
    if (line.checked && !legalMoves(line, 1).length)
      return {
        purpose: "詰み筋",
        reason: prefix + label(at) + "に進んで詰みます。",
      }
    if (move.promote)
      return {
        purpose: "成りを狙う",
        reason: prefix + label(at) + "で成ります。",
      }
    if (move.capturedPieceType)
      return {
        purpose: name(move.capturedPieceType) + "を取る手順",
        reason: prefix + label(at) + "の" + name(move.capturedPieceType) + "を取ります。",
      }
    if (line.checked)
      return {
        purpose: "王手を狙う",
        reason: prefix + label(at) + "に進んで王手をかけます。",
      }
  }
}
