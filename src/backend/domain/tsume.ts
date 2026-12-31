import { Color, PieceType, Position, countNotExistingPieces } from "tsshogi"
import { legalMoves } from "../../shared/legalMoves.ts"

type MateDepth = 1 | 3 | 5

function validatePlacement(position: Position, color: Color) {
  const files = new Set<number>()
  for (const square of position.board.listSquaresByColor(color)) {
    const type = position.board.at(square)!.type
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

export function initialPosition(sfen: string) {
  const position = Position.newBySFEN(sfen)
  if (
    !position ||
    position.color !== Color.BLACK ||
    position.board.isChecked(Color.WHITE) ||
    !/^([^kK]*k[^kK]*)$/.test(sfen.split(" ")[0] ?? "") ||
    Object.entries(countNotExistingPieces(position)).some(
      ([type, n]) => n !== (type === PieceType.KING ? 1 : 0),
    )
  )
    throw Error("初形または残り駒が不正です")
  for (const color of [Color.BLACK, Color.WHITE]) validatePlacement(position, color)
  return position
}

export function after(position: Position, usi: string) {
  const next = position.clone()
  const move = next.createMoveByUSI(usi)
  if (!move || !next.doMove(move)) throw Error(usi)
  return next
}

// 一つでも詰みを逃れる応手があれば、この王手は不採用。
function checkLine(checked: Position, move: string, depth: MateDepth): string[] | null {
  const replies = legalMoves(checked, depth === 1 ? 1 : Infinity)
  if (!replies.length) return [move]
  if (depth === 1) return null
  let line: string[] = []
  for (const reply of replies) {
    const rest = winningLine(after(checked, reply), depth === 5 ? 3 : 1)
    if (!rest) return null
    if (replies.length === 1 && rest.length) line = [move, reply, ...rest]
  }
  return line
}

// null は不詰、空配列は詰むが手順が複数。変化のある別解も余詰として数える。
export function winningLine(position: Position, depth: MateDepth): string[] | null {
  let solution: string[] | null = null
  for (const move of legalMoves(position)) {
    const next = after(position, move)
    if (!next.checked) continue
    const line = checkLine(next, move, depth)
    if (!line) continue
    if (solution || !line.length) return []
    solution = line
  }
  return solution
}

export function solve(sfen: string, depth: MateDepth) {
  const position = initialPosition(sfen)
  const line = winningLine(position, depth)
  if (!line?.length) throw Error("解が一意ではありません")
  if (line.length !== depth) throw Error(line.length + "手詰め")
  if (
    line
      .reduce(after, position)
      .hand(Color.BLACK)
      .counts.some((c) => c.count)
  )
    throw Error("駒余り")
  return line
}
