import { attacks, canMove } from "./attacks.ts"
import { adjacent } from "./coordinates.ts"
import { Color, PieceType, Position, Square, pieceTypeToStringForMove as name } from "tsshogi"
import { label } from "../../shared/moveIntent.ts"

const points = (squares: Square[]) => squares.map(label).join("・")
function advances(side: Color, from: Square, to: Square) {
  return side === Color.BLACK ? from.rank > to.rank : from.rank < to.rank
}

type Line = { rank: number; pv: string[] }

// 別の候補でも同じ手数まで読み筋がある場合だけ、同じ地点の違いを示す。
function compare(
  start: Position,
  alternatives: Line[],
  ply: number,
  target: Square,
  effect: (position: Position) => boolean,
  difference: string,
) {
  for (const line of alternatives) {
    if (line.pv.length < ply) continue
    const p = start.clone()
    for (const usi of line.pv.slice(0, ply)) {
      const m = p.createMoveByUSI(usi)
      if (!m || !p.doMove(m)) return ""
    }
    if (!effect(p)) return `第${line.rank}候補の${ply}手目では、${label(target)}${difference}。`
  }
  return ""
}

function continuationIntent(
  before: Position,
  after: Position,
  from: Square,
  to: Square,
  steps: string[],
  alternatives: Line[],
) {
  const side = before.color
  const enemy = after.color
  const piece = after.board.at(to)!
  // 初手の駒が再び動く手順と、空けた地点に別の駒が進む手順を区別する。
  const line = after.clone()
  let tracked: Square | undefined = to
  let route = ""
  for (const [i, usi] of steps.entries()) {
    const m = line.createMoveByUSI(usi)
    if (!m || !line.doMove(m)) break
    if (i % 2 === 0) {
      if (tracked?.equals(m.to)) {
        // 突いた歩が相手の歩に取られ、直後に同じ地点で取り返す手順。
        const nextMove = steps[i + 1]
        if (
          piece.type === PieceType.PAWN &&
          m.pieceType === PieceType.PAWN &&
          nextMove !== undefined
        ) {
          const take = line.createMoveByUSI(nextMove)
          if (take && take.to.equals(to) && take.from instanceof Square && line.isValidMove(take))
            return {
              purpose: "歩をぶつける",
              reason: `${label(to)}で歩をぶつけます。読み筋では${i + 2}手目に相手の歩に取られ、${label(take.from)}の${name(take.pieceType)}で取り返します。`,
            }
        }
        tracked = undefined
      }
      continue
    }
    if (!(m.from instanceof Square)) continue
    const follows = tracked?.equals(m.from)
    if (follows) tracked = m.to
    if (!follows && !m.to.equals(from)) continue
    const who = label(m.from) + "の" + name(m.pieceType)
    const prefix = follows ? "" : label(from) + "を空け、"
    const text = prefix + `読み筋では${i + 2}手目に${who}が${label(m.to)}に進みます。`
    const own = line.clone()
    own.setColor(side)
    const target = line.board
      .listSquaresByColor(enemy)
      .find(
        (s) =>
          before.board.at(s)?.equals(line.board.at(s)!) &&
          !before.board.hasPower(s, side) &&
          canMove(own, m.to, s),
      )
    if (target) {
      const victim = name(line.board.at(target)!.type)
      const diff = compare(
        before,
        alternatives,
        i + 2,
        target,
        (p) =>
          !p.board.at(target)?.equals(line.board.at(target)!) || p.board.hasPower(target, side),
        "の" + victim + "にはまだ利きが届きません",
      )
      return {
        purpose: "攻めの準備",
        reason: text + label(target) + "の" + victim + "に狙いを付けます。" + diff,
      }
    }
    if (!route && advances(side, m.from, m.to) && !m.capturedPieceType && !m.promote) {
      const arrival = line.board.at(m.to)!
      route =
        text +
        compare(
          before,
          alternatives,
          i + 2,
          m.to,
          (p) => !!p.board.at(m.to)?.equals(arrival),
          "に味方の" + name(arrival.type) + "はいません",
        )
    }
  }
  if (route && piece.type !== PieceType.KING) return { purpose: "駒の進出", reason: route }
}

export function positionalIntent(
  before: Position,
  after: Position,
  from: Square,
  to: Square,
  steps: string[],
  alternatives: Line[],
) {
  const side = before.color
  const enemy = after.color
  const piece = after.board.at(to)!
  if (before.checked || after.checked || before.board.at(from)?.type !== piece.type) return
  const moved = name(piece.type)
  const next = after.clone()
  next.setColor(side)

  const continuation = continuationIntent(before, after, from, to, steps, alternatives)
  if (continuation) return continuation

  const king = after.board.findKing(side)
  if (!king || piece.type === PieceType.KING) return
  if (after.board.hasPower(to, enemy)) return
  // 味方が通れるようになったマス。特に歩を突いて桂や銀の進路を空ける手。
  const freed = after
    .listAttackers(from)
    .find(
      (s) =>
        !s.equals(to) &&
        advances(side, s, from) &&
        !after.board.hasPower(from, enemy) &&
        after.board.at(s)?.color === side &&
        after.board.at(s)?.type !== PieceType.KING &&
        canMove(next, s, from),
    )
  if (freed)
    return {
      purpose: "進路を空ける",
      reason: `${moved}を動かして${label(from)}を空け、${label(freed)}の${name(after.board.at(freed)!.type)}がそこへ進めるようにします。`,
    }

  const defenders = (p: Position, s: Square) =>
    p
      .listAttackers(s)
      .filter((a) => p.board.at(a)?.color === side && p.board.at(a)?.type !== PieceType.KING).length
  const guard = Square.all.find(
    (s) =>
      adjacent(s, king) &&
      attacks(after, to, s) &&
      defenders(after, s) > defenders(before, s) &&
      (after.board.hasPower(s, enemy) ||
        (advances(side, king, s) && after.board.at(s)?.color === side)),
  )
  if (guard) {
    const count = defenders(after, guard)
    const diff = compare(
      before,
      alternatives,
      1,
      guard,
      (p) => defenders(p, guard) >= count,
      "に利く味方の駒は玉を除くと、この手より少なくなります",
    )
    return {
      purpose: "玉周辺の守り",
      reason:
        `${label(to)}の${moved}で玉の隣の${label(guard)}を支えます。玉以外にこの地点を守る駒が${count}枚になります。` +
        diff,
    }
  }

  const forward = Square.all.filter(
    (s) => advances(side, to, s) && attacks(after, to, s) && !attacks(before, from, s),
  )
  // 相手も利かせている地点に、味方の駒と合わせて利きを増やす。
  for (const s of forward) {
    if (
      after.board.at(s) ||
      !after.board.hasPower(s, enemy) ||
      defenders(after, s) <= defenders(before, s) ||
      !canMove(next, to, s)
    )
      continue
    const partner = after
      .listAttackers(s)
      .find(
        (a) =>
          !a.equals(to) &&
          after.board.at(a)?.color === side &&
          after.board.at(a)?.type !== PieceType.KING &&
          attacks(before, a, s) &&
          canMove(next, a, s),
      )
    if (!partner) continue
    const diff = compare(
      before,
      alternatives,
      1,
      s,
      (p) => defenders(p, s) >= defenders(after, s),
      "に利く味方の駒は玉を除くと、この手より少なくなります",
    )
    return {
      purpose: "利きを重ねる",
      reason:
        `相手も利かせている${label(s)}に、${label(partner)}の${name(after.board.at(partner)!.type)}と${label(to)}の${moved}の利きを重ねます。` +
        diff,
    }
  }
  const paths = forward.filter(
    (s) =>
      !after.board.at(s) &&
      !after.board.hasPower(s, enemy) &&
      canMove(next, to, s) &&
      !canMove(before, from, s),
  )
  if (paths[0] && (paths.length > 1 || paths[0].file !== to.file || forward.length > 1)) {
    const choices = points(paths.slice(0, 3))
    return {
      purpose: "進出の準備",
      reason: `${label(to)}に${moved}を移すと、今の配置なら次に${choices}へ進めます。`,
    }
  }
  const backed = forward.filter((s) => after.board.at(s)?.color === side)
  if (backed.length >= 2)
    return {
      purpose: "味方の駒を支える",
      reason: `${label(to)}の${moved}で、${backed.map((s) => label(s) + "の" + name(after.board.at(s)!.type)).join("・")}をまとめて支えます。`,
    }

  if (piece.type !== PieceType.PAWN) return
  const gap = forward[0]
  if (gap && !after.board.at(gap) && canMove(next, to, gap)) {
    const opposite = after
      .listAttackers(gap)
      .find(
        (s) =>
          after.board.at(s)?.color === enemy &&
          after.board.at(s)?.type === PieceType.PAWN &&
          canMove(after, s, gap),
      )
    if (opposite)
      return {
        purpose: "歩で争う",
        reason: `${label(to)}に歩を突き、相手の${label(opposite)}の歩も利いている${label(gap)}を争います。`,
      }
  }
  return commonShape(before, from, to, steps, alternatives)
}

// 歩を突いた手と、空いた地点を金銀で支える手が、異なる手順で同時に成立するか。
function commonShape(
  start: Position,
  from: Square,
  to: Square,
  steps: string[],
  alternatives: Line[],
) {
  if (alternatives.length < 2) return
  const push = from.usi + to.usi
  function formations(pv: string[]) {
    const p = start.clone()
    const shapes = new Set<string>()
    for (const [i, usi] of pv.slice(0, 9).entries()) {
      const move = p.createMoveByUSI(usi)
      if (
        !move ||
        move.capturedPieceType ||
        move.promote ||
        !(move.from instanceof Square) ||
        !p.doMove(move) ||
        p.checked
      )
        break
      if (i % 2 || !p.board.at(to)?.equals(start.board.at(from)!) || p.board.at(from)) continue
      for (const a of p.listAttackers(from)) {
        const guard = p.board.at(a)!
        if (
          guard.color === start.color &&
          [PieceType.GOLD, PieceType.SILVER].includes(guard.type) &&
          !start.board.at(a)?.equals(guard)
        )
          shapes.add(label(a) + "の" + name(guard.type))
      }
    }
    return shapes
  }
  const own = formations([push, ...steps])
  if (!own.size) return
  const matches = alternatives
    .filter(({ pv }) => pv.slice(1, 9).includes(push))
    .map(({ pv }) => formations(pv))
  for (const guard of own) {
    if (matches.filter((s) => s.has(guard)).length >= 2)
      return {
        purpose: "共通の駒組み",
        reason: `${label(to)}に歩を突き、空いた${label(from)}を${guard}で支える形です。他の2つの候補の読み筋でも、手順を変えてこの形になります。`,
      }
  }
}
