import { type NonEmpty } from "../../shared/arrays.ts"
import {
  unpromotedPieceType,
  Position,
  Square,
  pieceTypeToStringForMove as name,
} from "tsshogi"
import { label, unknownReason } from "../../shared/moveIntent.ts"
import { legalMoves } from "../../shared/legalMoves.ts"
import { positionalIntent } from "./positionalIntent.ts"
import { moveEffect } from "./moveEffect.ts"
import { quietMove } from "./quietMove.ts"

export { label }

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

export function explainLine(
  sfen: string,
  pv: NonEmpty<string>,
  alternatives: { rank: number; pv: string[] }[] = [],
) {
  const steps = pv.slice(1, 9)
  const usi = pv[0]
  const [reply, follow] = steps
  const prior = Position.newBySFEN(sfen)!
  const p = prior.clone()
  const m = p.createMoveByUSI(usi)!
  const side = p.color
  const checked = p.checked
  p.doMove(m)
  // Use coordinates relative to the mover so the patterns work on both sides.
  const sq = (f: number, r: number) =>
    side === "black" ? new Square(f, r) : new Square(10 - f, 10 - r)
  const at = (f: number, r: number) => prior.board.at(sq(f, r))
  const own = (f: number, r: number, piece: string) =>
    at(f, r)?.color === side && at(f, r)?.sfen.toUpperCase() === piece
  const dest = (f: number, r: number) => m.to.equals(sq(f, r))
  const point = (f: number, r: number) => label(sq(f, r))
  if (
    !p.checked &&
    !checked &&
    !m.capturedPieceType &&
    m.from instanceof Square
  ) {
    if (
      m.pieceType === "gold" &&
      dest(7, 8) &&
      own(8, 7, "P") &&
      own(8, 8, "B")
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
    if (m.pieceType === "pawn" && dest(7, 6) && own(8, 8, "B") && !at(6, 6)) {
      const exchange =
        [5, 4, 3].every((i) => !at(i, i)) &&
        at(2, 2)?.sfen.toUpperCase() === "B" &&
        at(2, 2)?.color !== side
      return {
        purpose: "角道を開く",
        reason:
          point(8, 8) +
          "の角の通り道を開きます。" +
          (exchange
            ? "相手の" +
              point(2, 2) +
              "の角まで利きが届き、双方が角交換を狙えます。"
            : "角が" + point(6, 6) + "まで動けるようになります。"),
      }
    }
    if (
      m.pieceType === "pawn" &&
      dest(2, 5) &&
      own(2, 8, "R") &&
      !at(2, 7) &&
      !at(2, 4) &&
      at(2, 3)?.color !== side &&
      at(2, 3)?.type === "pawn"
    )
      return {
        purpose: "飛車先を伸ばす",
        reason:
          "飛車の前の歩を伸ばします。次に" +
          point(2, 4) +
          "歩とぶつけ、相手が歩で取れば飛車で取り返す狙いです。",
      }
  }
  const enemy = p.color
  const king = p.board.findKing(enemy)
  const moved = name(p.board.at(m.to)!.type)
  const captured = m.capturedPieceType
  const gained = captured && unpromotedPieceType(captured)
  const response = reply ? p.createMoveByUSI(reply) : null
  const line = p.clone()
  const next =
    response && line.doMove(response) && follow
      ? line.createMoveByUSI(follow)
      : null
  const captureLine =
    next && next.capturedPieceType
      ? label(next.to) + "の" + name(next.capturedPieceType) + "を取れます。"
      : ""

  const continuation = captureLine ? "続いて" + captureLine : ""
  if (p.checked) {
    let reason = "王手で相手の応手を限定します。"
    if (response?.to.equals(m.to) && response.capturedPieceType)
      reason =
        "読み筋では、相手は" +
        name(response.pieceType) +
        "で" +
        label(m.to) +
        "の" +
        moved +
        "を取ります。"
    else if (response?.pieceType === "king")
      reason =
        "読み筋では、王手で相手の玉を" + label(response.to) + "へ追います。"
    else if (response)
      reason =
        "読み筋では、相手は" +
        label(response.to) +
        name(response.pieceType) +
        "で王手をしのぎます。"
    return { purpose: "王手", reason: reason + continuation }
  }

  const ring = king
    ? Square.all.filter(
        (s) =>
          !s.equals(king) &&
          Math.abs(s.file - king.file) <= 1 &&
          Math.abs(s.rank - king.rank) <= 1,
      )
    : []
  const guards = (position: Position, from: Square) =>
    ring.filter((s) => position.listAttackers(s).some((a) => a.equals(from)))
  const describe = (s: Square) => label(s) + "の" + name(p.board.at(s)!.type)
  const points = (squares: Square[]) => squares.map(label).join("・")
  const attack = p.clone()
  attack.setColor(side)
  const legal = (pos: Position, from: Square, to: Square) => {
    const move = pos.createMove(from, to)
    return (
      !!move && (pos.isValidMove(move) || pos.isValidMove(move.withPromote()))
    )
  }
  const targets = p.board
    .listSquaresByColor(enemy)
    .filter(
      (s) =>
        legal(attack, m.to, s) &&
        (!(m.from instanceof Square) || !legal(prior, m.from, s)),
    )
  const valuable = targets.filter((s) => p.board.at(s)!.type !== "pawn")
  if (valuable.length >= 2)
    return {
      purpose: "両取り",
      reason:
        moved +
        "で" +
        valuable.slice(0, 2).map(describe).join("と") +
        "を同時に狙います。",
    }

  if (
    captured &&
    next?.pieceType === "king" &&
    next.capturedPieceType &&
    response?.capturedPieceType &&
    response.to.equals(next.to) &&
    prior.listAttackers(next.to).some((s) => s.equals(m.to))
  ) {
    return {
      purpose: "玉で取り返す準備",
      reason:
        label(m.to) +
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
  if (gained && next && next.from === gained && !prior.hand(side).count(gained))
    return {
      purpose: "取った" + name(gained) + "を活用",
      reason:
        label(m.to) +
        "の" +
        name(captured!) +
        "を取り、" +
        name(gained) +
        "を持ち駒にします。読み筋では次にその駒を" +
        label(next.to) +
        "に打ちます。",
    }

  if (captured) {
    const defended = guards(prior, m.to).filter(
      (s) =>
        !p
          .listAttackers(s)
          .some((a) => p.board.at(a)?.color === enemy && !a.equals(king!)),
    )
    if (defended.length)
      return {
        purpose: "玉の守りを崩す",
        reason:
          label(m.to) +
          "の" +
          name(captured) +
          "を取ると、相手の玉以外に" +
          points(defended) +
          "を守る駒がなくなります。",
      }
    if (captured === "pawn") {
      const push = new Square(
        m.to.file,
        m.to.rank + (enemy === "black" ? -1 : 1),
      )
      const threat = prior.clone()
      threat.setColor(enemy)
      const pawn = push.valid && threat.createMove(m.to, push)
      if (pawn && threat.isValidMove(pawn.withPromote()))
        return {
          purpose: "歩成を防ぐ",
          reason:
            label(m.to) +
            "の歩を先に取り、" +
            label(push) +
            "にと金を作らせません。",
        }
    }
  }
  for (const target of valuable) {
    const protectedSquares = guards(p, target)
    if (protectedSquares.length)
      return {
        purpose: "守りの" + name(p.board.at(target)!.type) + "を狙う",
        reason:
          "相手の玉のそばで" +
          points(protectedSquares) +
          "を守る" +
          describe(target) +
          "を狙います。",
      }
  }
  if (king) {
    const previous = prior.clone()
    previous.setColor(enemy)
    const blocked = ring.filter(
      (s) =>
        legal(previous, king, s) &&
        !legal(p, king, s) &&
        p.board.hasPower(s, side),
    )
    if (blocked.length)
      return {
        purpose: "退路を狭める",
        reason:
          points(blocked) +
          "に利きが届き、相手の玉がそこへ逃げられなくなります。",
      }
  }
  if (m.pieceType === "pawn" && !m.promote) {
    const to = new Square(m.to.file, m.to.rank + (side === "black" ? -1 : 1))
    const push = to.valid && attack.createMove(m.to, to)
    if (push && attack.isValidMove(push.withPromote()))
      return {
        purpose: "と金を狙う",
        reason:
          "この歩が残れば、次に" +
          label(to) +
          (push.capturedPieceType
            ? "の" + name(push.capturedPieceType) + "を取って"
            : "に進んで") +
          "と金を作れます。",
      }
  }
  const origin = m.from
  const ownKing = p.board.findKing(side)
  if (
    ownKing &&
    response?.capturedPieceType &&
    !response.to.equals(m.to) &&
    Math.abs(response.to.file - ownKing.file) <= 1 &&
    Math.abs(response.to.rank - ownKing.rank) <= 1 &&
    p.listAttackers(response.to).some((s) => s.equals(m.to)) &&
    (!(origin instanceof Square) ||
      !prior.listAttackers(response.to).some((s) => s.equals(origin)))
  ) {
    return {
      purpose: "玉の守りを厚くする",
      reason:
        "相手が狙う" +
        describe(response.to) +
        "に、" +
        label(m.to) +
        "の" +
        moved +
        "で守りを加えます。",
    }
  }
  const protectedPiece = p.board
    .listSquaresByColor(side)
    .find(
      (s) =>
        !s.equals(m.to) &&
        !prior.board.hasPower(s, side) &&
        p.board.hasPower(s, side) &&
        p.board.hasPower(s, enemy),
    )
  if (protectedPiece)
    return {
      purpose: name(p.board.at(protectedPiece)!.type) + "を守る",
      reason:
        "相手が狙う" + describe(protectedPiece) + "に新しく守りが付きます。",
    }
  if (valuable[0])
    return {
      purpose: name(p.board.at(valuable[0])!.type) + "を狙う",
      reason:
        label(m.to) +
        "の" +
        moved +
        "で" +
        describe(valuable[0]) +
        "を攻めます。" +
        continuation,
    }
  if (
    m.promote &&
    (m.pieceType === "rook" || m.pieceType === "bishop") &&
    (side === "black" ? m.to.rank <= 3 : m.to.rank >= 7)
  ) {
    return {
      purpose: "敵陣に侵入",
      reason:
        label(m.to) +
        "に" +
        moved +
        "を作り、" +
        (m.pieceType === "rook" ? "斜め" : "縦横") +
        "にも一マス動けるようになります。" +
        continuation,
    }
  }
  if (captured && gained)
    return {
      purpose: "",
      reason:
        label(m.to) +
        "の" +
        name(captured) +
        "を取り、" +
        name(gained) +
        "を持ち駒にします。" +
        continuation,
    }
  const plan = reply && follow && followPiece(p, m.to, steps)
  if (plan) return plan
  if (continuation)
    return { purpose: "", reason: "読み筋では相手の応手の後、" + captureLine }
  return (
    quietMove(prior, p, origin, m.to) ??
    (origin instanceof Square
      ? positionalIntent(prior, p, origin, m.to, steps, alternatives)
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
        reason:
          prefix +
          label(at) +
          "の" +
          name(move.capturedPieceType) +
          "を取ります。",
      }
    if (line.checked)
      return {
        purpose: "王手を狙う",
        reason: prefix + label(at) + "に進んで王手をかけます。",
      }
  }
}
