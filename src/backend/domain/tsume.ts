import { Color, PieceType, Position, countNotExistingPieces } from "tsshogi"
import { legalMoves } from "./kif.ts"

export function initialPosition(sfen: string) {
  const p = Position.newBySFEN(sfen)
  if (
    !p ||
    p.color !== Color.BLACK ||
    p.board.isChecked(Color.WHITE) ||
    !/^([^kK]*k[^kK]*)$/.test(sfen.split(" ")[0] ?? "") ||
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

// null は不詰、空配列は詰むが手順が複数。変化のある別解も余詰として数える。
export function winningLine(p: Position, depth: 1 | 3 | 5): string[] | null {
  let solution: string[] | null = null
  attack: for (const move of legalMoves(p)) {
    const q = after(p, move)
    if (!q.checked) continue
    const replies = legalMoves(q, depth === 1 ? 1 : Infinity)
    if (depth === 1 && replies.length) continue
    let line = [move]
    for (const reply of replies) {
      const rest = winningLine(after(q, reply), depth === 5 ? 3 : 1)
      if (!rest) continue attack
      line = replies.length === 1 && rest.length ? [move, reply, ...rest] : []
    }
    if (solution || !line.length) return []
    solution = line
  }
  return solution
}

export function solve(sfen: string, depth: 1 | 3 | 5) {
  const p = initialPosition(sfen)
  const line = winningLine(p, depth)
  if (!line?.length) throw Error("解が一意ではありません")
  if (line.length !== depth) throw Error(line.length + "手詰め")
  if (
    line
      .reduce(after, p)
      .hand(Color.BLACK)
      .counts.some((c) => c.count)
  )
    throw Error("駒余り")
  return line
}
