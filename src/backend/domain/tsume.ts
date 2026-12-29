import { Color, PieceType, Position, countNotExistingPieces } from "tsshogi"
import { legalMoves } from "./kif.ts"

export function initialPosition(sfen: string) {
  const p = Position.newBySFEN(sfen)
  if (
    !p ||
    p.color !== Color.BLACK ||
    p.board.isChecked(Color.WHITE) ||
    !/^([^kK]*k[^kK]*)$/.test(sfen.split(" ")[0]) ||
    Object.entries(countNotExistingPieces(p)).some(
      ([type, n]) => n !== (type === "king" ? 1 : 0),
    )
  )
    throw Error("初形または残り駒が不正です")
  for (const color of [Color.BLACK, Color.WHITE]) {
    const files = new Set<number>()
    for (const square of p.board.listSquaresByColor(color)) {
      const type = p.board.at(square)!.type
      const rank = color === Color.BLACK ? square.rank : 10 - square.rank
      if (type === PieceType.PAWN) {
        if (files.has(square.file)) throw Error("二歩")
        files.add(square.file)
      }
      if (
        (rank === 1 && [PieceType.PAWN, PieceType.LANCE].includes(type)) ||
        (rank <= 2 && type === PieceType.KNIGHT)
      )
        throw Error("行き所のない駒")
    }
  }
  return p
}

export function after(p: Position, usi: string) {
  const q = p.clone()
  const move = q.createMoveByUSI(usi)
  if (!move || !q.doMove(move)) throw Error(usi)
  return q
}

export function mates(p: Position) {
  return legalMoves(p).filter((move) => {
    const q = after(p, move)
    return q.checked && !legalMoves(q, 1).length
  })
}

// 一意性を調べる前に、全応手を詰ませられる初手をすべて数える。
export function solveThree(sfen: string) {
  const p = initialPosition(sfen)
  const solutions = []
  for (const first of legalMoves(p)) {
    const q = after(p, first)
    if (!q.checked) continue
    const replies = legalMoves(q)
    if (!replies.length) throw Error("1手詰")
    const lines = []
    for (const reply of replies) {
      const ends = mates(after(q, reply))
      if (!ends.length) break
      lines.push(...ends.map((end) => [first, reply, end]))
    }
    if (new Set(lines.map((line) => line[1])).size === replies.length)
      solutions.push(...lines)
  }
  if (solutions.length !== 1)
    throw Error("解が一意ではありません " + JSON.stringify(solutions))
  const line = solutions[0]
  if (
    line
      .reduce(after, p)
      .hand(Color.BLACK)
      .counts.some((c) => c.count)
  )
    throw Error("駒余り")
  return line
}
