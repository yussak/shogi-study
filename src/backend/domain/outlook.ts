import { Color, Position, Square, formatMove, reverseColor, pieceTypeToStringForMove as name } from "tsshogi"
import { legalMoves } from "./kif.ts"
import { label } from "./hints.ts"

// Rough inventory units, independent of the engine's evaluation scale.
const weights: Record<string, number> = {
  pawn: 1, lance: 3, knight: 4, silver: 5, gold: 6, bishop: 8, rook: 10, king: 0,
}
function weight(type: string) {
  const value = weights[type]
  if (value === undefined) throw Error("Unknown piece: " + type)
  return value
}
const near = (a: Square, b: Square) =>
  Math.max(Math.abs(a.file - b.file), Math.abs(a.rank - b.rank)) <= 1

function shelter(p: Position, color: Color) {
  const king = p.board.findKing(color)!
  const own = p.clone()
  own.setColor(color)
  const attackers = new Map<string, string>()
  let guards = 0, escapes = 0, pressure = 0
  for (const s of Square.all.filter(s => near(s, king))) {
    const piece = p.board.at(s)
    if (piece?.color === color && ["gold", "silver"].includes(piece.type)) guards++
    const move = own.createMove(king, s)
    if (move && own.isValidMove(move)) escapes++
    if (p.board.hasPower(s, reverseColor(color))) pressure++
    for (const from of p.listAttackers(s)) {
      const attacker = p.board.at(from)!
      if (attacker.color !== color)
        attackers.set(from.usi, label(from) + name(attacker.type))
    }
  }
  return { guards, escapes, pressure, attackers }
}

function inventory(p: Position, color: Color) {
  const held = p.hand(color).counts.filter(c => c.count)
  const hand = held.map(c => name(c.type) + (c.count > 1 ? c.count : "")).join("・") || "なし"
  let material = held.reduce((sum, c) => sum + weight(c.type) * c.count, 0)
  const targets = new Set<string>()
  let reach = 0
  for (const s of p.board.listSquaresByColor(color)) {
    material += weight(p.board.at(s)!.unpromoted().type)
    if (p.board.hasPower(s, reverseColor(color))) targets.add(label(s) + name(p.board.at(s)!.type))
  }
  for (const s of Square.all) if (p.board.hasPower(s, color)) reach++
  return { hand, material, reach, targets: [...targets] }
}

export function outlookFacts(p: Position, ranked: string[]) {
  const side = p.color, opponent = reverseColor(side)
  const own = shelter(p, side), enemy = shelter(p, opponent)
  function describe(color: Color) {
    const { guards, escapes, attackers } = color === side ? own : enemy
    return { ...inventory(p, color), guards, escapes, attackers: [...attackers.values()] }
  }
  const legal = legalMoves(p)
  const preferred = ranked.filter(m => legal.includes(m))
  const options = [...new Set([...preferred, ...legal])].map(move => {
    const next = p.clone()
    const m = next.createMoveByUSI(move)!
    const notation = formatMove(next, m)
    next.doMove(m)
    const ours = shelter(next, side)
    const theirs = shelter(next, opponent)
    const cleared = own.attackers.get(m.to.usi)
    const defense = cleared ? cleared + "を取って自分の玉周りの攻め駒を減らす"
      : ours.escapes > own.escapes ? "自分の玉の逃げ道が" + own.escapes + "マスから" + ours.escapes + "マスに増える"
      : ours.pressure < own.pressure ? "自分の玉周辺への利きを減らす"
      : ours.guards > own.guards ? "自分の玉の隣の金銀を増やす" : ""
    const attack = next.checked ? "王手をかける"
      : theirs.escapes < enemy.escapes ? "相手の玉の逃げ道を狭める"
      : theirs.pressure > enemy.pressure ? "相手の玉周辺への利きを増やす" : ""
    const kind = defense && !next.checked ? "受け" : attack ? "攻め" : "別案"
    const effect = kind === "受け" ? defense : attack ||
      (m.capturedPieceType ? label(m.to) + "の" + name(m.capturedPieceType) + "を取る" : "")
    return { move, notation, kind, effect, rank: preferred.indexOf(move) + 1, check: next.checked, cleared }
  })
  const best = options[0]
  const other = options.slice(1)
  const contrast = best?.kind === "攻め" ? "受け" : "攻め"
  const second = other.find(x => x.rank && x.kind === contrast)
    ?? other.find(x => x.kind === contrast && (x.check || x.cleared))
    ?? other.find(x => x.kind === contrast)
    ?? other[0]
  return {
    checked: p.checked, black: describe(Color.BLACK), white: describe(Color.WHITE),
    plans: [best, second].filter(plan => plan !== undefined),
  }
}

// Support the displayed evaluation with events in its own principal variation.
export function lineEvidence(start: Position, line: string[]) {
  const p = start.clone()
  const events: { side: string, move: string, capture: string, check: boolean }[] = []
  for (const step of line) {
    const move = p.createMoveByUSI(step)
    if (!move || !p.isValidMove(move)) throw Error("Invalid line")
    const side = p.color
    const notation = formatMove(p, move)
    p.doMove(move)
    events.push({
      side, move: notation,
      capture: move.capturedPieceType ? name(move.capturedPieceType) : "",
      check: p.checked,
    })
  }
  return events
}
