import {
  PieceType,
  Color,
  Position,
  Square,
  formatMove,
  reverseColor,
  pieceTypeToStringForMove as name,
} from "tsshogi"
import type { Facts } from "../../shared/types/contracts.ts"
import { legalMoves } from "../../shared/legalMoves.ts"
import { label } from "../../shared/moveIntent.ts"

// Rough inventory units, independent of the engine's evaluation scale.
const weights: Partial<Record<PieceType, number>> = {
  [PieceType.PAWN]: 1,
  [PieceType.LANCE]: 3,
  [PieceType.KNIGHT]: 4,
  [PieceType.SILVER]: 5,
  [PieceType.GOLD]: 6,
  [PieceType.BISHOP]: 8,
  [PieceType.ROOK]: 10,
  [PieceType.KING]: 0,
}
function weight(type: PieceType) {
  const value = weights[type]
  if (value === undefined) throw Error("Unknown piece: " + type)
  return value
}
const near = (a: Square, b: Square) =>
  Math.max(Math.abs(a.file - b.file), Math.abs(a.rank - b.rank)) <= 1

function shelter(position: Position, color: Color) {
  const king = position.board.findKing(color)!
  const own = position.clone()
  own.setColor(color)
  const attackers = new Map<string, string>()
  let guards = 0,
    escapes = 0,
    pressure = 0
  for (const s of Square.all.filter((s) => near(s, king))) {
    const piece = position.board.at(s)
    if (piece?.color === color && [PieceType.GOLD, PieceType.SILVER].includes(piece.type)) guards++
    const move = own.createMove(king, s)
    if (move && own.isValidMove(move)) escapes++
    if (position.board.hasPower(s, reverseColor(color))) pressure++
    for (const from of position.listAttackers(s)) {
      const attacker = position.board.at(from)!
      if (attacker.color !== color) attackers.set(from.usi, label(from) + name(attacker.type))
    }
  }
  return { guards, escapes, pressure, attackers }
}

function inventory(position: Position, color: Color) {
  const held = position.hand(color).counts.filter((c) => c.count)
  const hand = held.map((c) => name(c.type) + (c.count > 1 ? c.count : "")).join("・") || "なし"
  let material = held.reduce((sum, c) => sum + weight(c.type) * c.count, 0)
  const targets = new Set<string>()
  let reach = 0
  for (const s of position.board.listSquaresByColor(color)) {
    const piece = position.board.at(s)!
    material += weight(piece.unpromoted().type)
    if (position.board.hasPower(s, reverseColor(color))) targets.add(label(s) + name(piece.type))
  }
  for (const s of Square.all) if (position.board.hasPower(s, color)) reach++
  return { hand, material, reach, targets: [...targets] }
}

type Shelter = ReturnType<typeof shelter>

function defensiveEffect(before: Shelter, after: Shelter, cleared: string | undefined) {
  if (cleared) return cleared + "を取って自分の玉周りの攻め駒を減らす"
  if (after.escapes > before.escapes)
    return "自分の玉の逃げ道が" + before.escapes + "マスから" + after.escapes + "マスに増える"
  if (after.pressure < before.pressure) return "自分の玉周辺への利きを減らす"
  if (after.guards > before.guards) return "自分の玉の隣の金銀を増やす"
  return ""
}

function attackingEffect(before: Shelter, after: Shelter, check: boolean) {
  if (check) return "王手をかける"
  if (after.escapes < before.escapes) return "相手の玉の逃げ道を狭める"
  if (after.pressure > before.pressure) return "相手の玉周辺への利きを増やす"
  return ""
}

// 第1候補と方針が異なる手のうち、解析候補、王手・攻め駒を取る手の順に優先する。
function selectPlans(options: Facts["plans"]) {
  const best = options[0]
  const other = options.slice(1)
  const contrast = best?.kind === "攻め" ? "受け" : "攻め"
  const second =
    other.find((x) => x.rank && x.kind === contrast) ??
    other.find((x) => x.kind === contrast && (x.check || x.cleared)) ??
    other.find((x) => x.kind === contrast) ??
    other[0]
  return [best, second].filter((plan) => plan !== undefined)
}

export function outlookFacts(position: Position, ranked: string[]) {
  const side = position.color
  const opponent = reverseColor(side)
  const own = shelter(position, side)
  const enemy = shelter(position, opponent)
  function describe(color: Color) {
    const { guards, escapes, attackers } = color === side ? own : enemy
    return { ...inventory(position, color), guards, escapes, attackers: [...attackers.values()] }
  }
  const legal = legalMoves(position)
  const preferred = ranked.filter((candidate) => legal.includes(candidate))
  const options = [...new Set([...preferred, ...legal])].map((move) => {
    const next = position.clone()
    const candidate = next.createMoveByUSI(move)!
    const notation = formatMove(next, candidate)
    next.doMove(candidate)
    const ours = shelter(next, side)
    const theirs = shelter(next, opponent)
    const cleared = own.attackers.get(candidate.to.usi)
    const defense = defensiveEffect(own, ours, cleared)
    const attack = attackingEffect(enemy, theirs, next.checked)
    const kind = defense && !next.checked ? "受け" : attack ? "攻め" : "別案"
    const effect =
      kind === "受け"
        ? defense
        : attack ||
          (candidate.capturedPieceType
            ? label(candidate.to) + "の" + name(candidate.capturedPieceType) + "を取る"
            : "")
    return {
      move,
      notation,
      kind,
      effect,
      rank: preferred.indexOf(move) + 1,
      check: next.checked,
      cleared,
    }
  })
  return {
    checked: position.checked,
    black: describe(Color.BLACK),
    white: describe(Color.WHITE),
    plans: selectPlans(options),
  }
}

// Support the displayed evaluation with events in its own principal variation.
export function lineEvidence(start: Position, line: string[]) {
  const position = start.clone()
  const events: Facts["events"] = []
  for (const step of line) {
    const move = position.createMoveByUSI(step)
    if (!move || !position.isValidMove(move)) throw Error("Invalid line")
    const side = position.color
    const notation = formatMove(position, move)
    position.doMove(move)
    events.push({
      side,
      move: notation,
      capture: move.capturedPieceType ? name(move.capturedPieceType) : "",
      check: position.checked,
    })
  }
  return events
}
