import type { Game } from "../../shared/types/contracts.ts"
import { legalMoves } from "../../shared/legalMoves.ts"
import {
  Color,
  countNotExistingPieces,
  importKIF,
  Move,
  reverseColor,
  Position,
  formatMove,
} from "tsshogi"

import { requireLegalMove } from "./usi.ts"

const MAX_RECORD_ENTRIES = 512
const MAX_VARIATION_MOVES = 256
// USI の最大5文字と、手番変更を表す ! の1文字。
const MAX_STUDY_STEP_LENGTH = 6

function validateStart(position: Position) {
  if (
    !position.board.findKing(Color.BLACK) ||
    !position.board.findKing(Color.WHITE) ||
    position.board.isChecked(reverseColor(position.color)) ||
    Object.values(countNotExistingPieces(position)).some((n) => n < 0)
  )
    throw Error("Invalid position")
}

export function readGame(text: string) {
  const kif = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")
  if (!/^手数-+指手/m.test(kif) || /^変化[：:]/m.test(kif)) throw Error("Expected main line")
  const numbered = kif.match(/^ *\d+\s+\S+/gm) ?? []
  if (numbered.length > MAX_RECORD_ENTRIES) throw Error("Too many moves")
  const record = importKIF(kif)
  if (record instanceof Error) throw record
  const position = record.position.clone()
  validateStart(position)
  const frames: Game["frames"] = [{ sfen: position.sfen, label: "開始局面", move: "" }]
  let result = ""
  const nodes = record.moves.slice(1)
  if (nodes.length !== numbered.length) throw Error("Incomplete record")
  for (const node of nodes) {
    if (result) throw Error("Unexpected move")
    if (!(node.move instanceof Move)) {
      result = node.displayText
      continue
    }
    if (!position.doMove(node.move)) throw Error("Illegal move")
    frames.push({
      sfen: position.getSFEN(frames.length + 1),
      label: node.displayText,
      move: node.move.usi,
    })
  }
  return { frames, result }
}

// Replay only the branch after the selected main-line position.
export function studyPosition(start: string, moves: unknown, ply: number, otherTurn = false) {
  if (!Array.isArray(moves) || moves.length > MAX_VARIATION_MOVES) throw Error("Invalid variation")
  const position = Position.newBySFEN(start)!
  const labels: string[] = []
  const history: string[] = []
  let previous = start
  // USI histories must alternate. Restart the engine line at the last turn change.
  let engineStart: string | undefined
  let offset = 0
  function switchTurn() {
    if (position.checked) throw Error("Cannot skip a check")
    position.setColor(reverseColor(position.color))
    offset = history.length
    engineStart = position.getSFEN(ply + offset + 1)
  }
  for (const step of moves) {
    if (typeof step !== "string" || step.length > MAX_STUDY_STEP_LENGTH) throw Error("Invalid move")
    const switched = step.startsWith("!")
    if (switched) switchTurn()
    const usi = switched ? step.slice(1) : step
    const move = requireLegalMove(position, usi, "Illegal variation")
    if (history.length === moves.length - 1) previous = position.sfen
    labels.push(formatMove(position, move))
    history.push(move.usi)
    position.doMove(move)
  }
  if (otherTurn) switchTurn()
  return {
    engineStart,
    engineMoves: history.slice(offset),
    position,
    sfen: position.getSFEN(ply + history.length + 1),
    previous,
    labels,
    history,
  }
}

export { legalMoves }

// The ! prefix belongs to the study API only, never to the USI engine.
export function studyMoves(position: Position) {
  const moves = legalMoves(position)
  if (position.checked) return moves
  const other = position.clone()
  other.setColor(reverseColor(position.color))
  return moves.concat(legalMoves(other).map((move) => "!" + move))
}
