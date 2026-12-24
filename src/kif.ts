import {
  Color,
  countNotExistingPieces,
  importKIF,
  Move,
  reverseColor,
  Square,
  Position,
  formatMove,
} from "tsshogi"

export function readGame(text: string) {
  const kif = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")
  if (!/^手数-+指手/m.test(kif) || /^変化[：:]/m.test(kif))
    throw Error("Expected main line")
  const numbered = kif.match(/^ *\d+\s+\S+/gm) ?? []
  if (numbered.length > 512) throw Error("Too many moves")
  const record = importKIF(kif)
  if (record instanceof Error) throw record
  const p = record.position.clone()
  if (
    !p.board.findKing(Color.BLACK) ||
    !p.board.findKing(Color.WHITE) ||
    p.board.isChecked(reverseColor(p.color)) ||
    Object.values(countNotExistingPieces(p)).some((n) => n < 0)
  )
    throw Error("Invalid position")
  const frames = [{ sfen: p.sfen, label: "開始局面", move: "" }]
  let result = ""
  const nodes = record.moves.slice(1)
  if (nodes.length !== numbered.length) throw Error("Incomplete record")
  for (const node of nodes) {
    if (result) throw Error("Unexpected move")
    if (!(node.move instanceof Move)) {
      result = node.displayText
      continue
    }
    if (!p.doMove(node.move)) throw Error("Illegal move")
    frames.push({
      sfen: p.getSFEN(frames.length + 1),
      label: node.displayText,
      move: node.move.usi,
    })
  }
  return { frames, result }
}

// Replay only the branch after the selected main-line position.
export function studyPosition(
  start: string,
  moves: unknown,
  ply: number,
  otherTurn = false,
) {
  if (!Array.isArray(moves) || moves.length > 256)
    throw Error("Invalid variation")
  const p = Position.newBySFEN(start)!
  const labels: string[] = []
  const history: string[] = []
  let previous = start
  // USI histories must alternate. Restart the engine line at the last turn change.
  let engineStart: string | undefined
  let offset = 0
  function switchTurn() {
    if (p.checked) throw Error("Cannot skip a check")
    p.setColor(reverseColor(p.color))
    offset = history.length
    engineStart = p.getSFEN(ply + offset + 1)
  }
  for (const step of moves) {
    if (typeof step !== "string" || step.length > 6) throw Error("Invalid move")
    const switched = step.startsWith("!")
    if (switched) switchTurn()
    const usi = switched ? step.slice(1) : step
    const move = p.createMoveByUSI(usi)
    if (!move || move.usi !== usi || !p.isValidMove(move))
      throw Error("Illegal variation")
    if (history.length === moves.length - 1) previous = p.sfen
    labels.push(formatMove(p, move))
    history.push(move.usi)
    p.doMove(move)
  }
  if (otherTurn) switchTurn()
  return {
    engineStart,
    engineMoves: history.slice(offset),
    position: p,
    sfen: p.getSFEN(ply + history.length + 1),
    previous,
    labels,
    history,
  }
}

export function legalMoves(p: Position, limit = Infinity) {
  const inHand = p
    .hand(p.color)
    .counts.filter((c) => c.count > 0)
    .map((c) => c.type)
  const moves: string[] = []
  for (const from of [...p.board.listSquaresByColor(p.color), ...inHand]) {
    for (const to of Square.all) {
      const move = p.createMove(from, to)
      if (!move) continue
      if (p.isValidMove(move)) moves.push(move.usi)
      if (moves.length === limit) return moves
      if (from instanceof Square && p.isValidMove(move.withPromote()))
        moves.push(move.withPromote().usi)
      if (moves.length === limit) return moves
    }
  }
  return moves
}

// The ! prefix belongs to the study API only, never to the USI engine.
export function studyMoves(p: Position) {
  const moves = legalMoves(p)
  if (p.checked) return moves
  const other = p.clone()
  other.setColor(reverseColor(p.color))
  return moves.concat(legalMoves(other).map((move) => "!" + move))
}
