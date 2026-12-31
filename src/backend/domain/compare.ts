import {
  type Move,
  PieceType,
  Position,
  Square,
  formatMove,
  pieceTypeToStringForMove as name,
} from "tsshogi"
import { isNonEmpty, type NonEmpty } from "../../shared/arrays.ts"
import { label } from "../../shared/moveIntent.ts"
import { attacks } from "./attacks.ts"

const MIN_COMPARISON_LINES = 2
const MAX_COMPARISON_LINES = 3
const MAX_LINE_LENGTH = 16
const MAX_DISPLAYED_EFFECTS = 2
const MAX_DISPLAYED_SQUARES = 3

function isValidLine(value: unknown): value is NonEmpty<string> {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= MAX_LINE_LENGTH &&
    value.every(
      (move) => typeof move === "string" && /^[1-9PLNSGBR][a-i*][1-9][a-i]\+?$/.test(move),
    )
  )
}

function validateLines(lines: unknown) {
  if (
    !Array.isArray(lines) ||
    lines.length < MIN_COMPARISON_LINES ||
    lines.length > MAX_COMPARISON_LINES ||
    !lines.every(isValidLine) ||
    new Set(lines.map((line) => line[0])).size !== lines.length
  )
    throw Error("Invalid comparison")
  return lines
}

function requireLegalMove(position: Position, usi: string, message: string) {
  const move = position.createMoveByUSI(usi)
  if (!move || move.usi !== usi || !position.isValidMove(move)) throw Error(message)
  return move
}

function formatMoveTitle(position: Position, move: Move) {
  const notation = formatMove(position, move)
  return move.from instanceof Square || notation.endsWith("打") ? notation : `${notation}打`
}

function collectEffects(after: Position, first: Move, reach: Square[]) {
  const effects = new Set<string>()
  if (after.checked) effects.add("王手をかける")
  if (first.capturedPieceType)
    effects.add(`${label(first.to)}の${name(first.capturedPieceType)}を取る`)
  for (const square of reach) {
    const target = after.board.at(square)
    if (!target || target.type === PieceType.KING) continue
    const action = target.color === first.color ? "を守る" : "を狙う"
    effects.add(`${label(square)}の${name(target.type)}${action}`)
  }
  return effects
}

function replayContinuation(after: Position, continuation: string[]) {
  const position = after.clone()
  return continuation.map((usi) => {
    const move = requireLegalMove(position, usi, "Invalid line")
    const text = formatMove(position, move)
    position.doMove(move)
    return {
      usi,
      text,
      sfen: position.sfen,
      check: position.checked,
      captured: move.capturedPieceType,
    }
  })
}

function describeLine(root: Position, [initial, ...continuation]: NonEmpty<string>) {
  const first = requireLegalMove(root, initial, "Invalid move")
  const title = formatMoveTitle(root, first)
  const after = root.clone()
  after.doMove(first)
  const reach = Square.all.filter((square) => attacks(after, first.to, square))
  const effects = collectEffects(after, first, reach)
  const steps = replayContinuation(after, continuation)
  return { title, effects, reach, after, steps, first }
}

type Line = ReturnType<typeof describeLine>

function divergence(line: Line, alternative: Line) {
  if (line.first.pieceType !== alternative.first.pieceType) return ""
  const position = alternative.after.clone()
  // 初手の駒を次に動かすときだけ、比較先の移動元から同じ地点へ進める。
  let originalSquare: string | undefined = line.first.to.usi
  for (const [index, step] of line.steps.entries()) {
    let usi = step.usi
    if (originalSquare !== undefined && index % 2 === 1 && usi.startsWith(originalSquare)) {
      usi = alternative.first.to.usi + usi.slice(2)
      originalSquare = undefined
    }
    const move = position.createMoveByUSI(usi)
    if (!move || !position.isValidMove(move)) {
      const previous = line.steps[index - 1]
      const prefix = previous ? `${previous.text}の後の` : ""
      return `${prefix}${step.text}は、${alternative.title}の形では同じように指せません。`
    }
    if (step.captured && !move.capturedPieceType)
      return `${step.text}で${name(step.captured)}を取れますが、${alternative.title}の形では取れません。`
    position.doMove(move)
    if (step.check && !position.checked)
      return `${step.text}が王手になります。${alternative.title}の形では王手になりません。`
    if (position.sfen === step.sfen) break
  }
  return ""
}

// 王手の駒打ちと、初手の駒で取る応手の両方が合法な場合に限る。
function cover(line: Line, uniqueSquares: Square[]) {
  const { after, first } = line
  const hand = after.hand(after.color).counts
  for (const square of uniqueSquares) {
    if (after.board.at(square)) continue
    for (const { type, count } of hand) {
      if (!count) continue
      const position = after.clone()
      const drop = position.createMove(type, square)
      if (!drop || !position.isValidMove(drop)) continue
      position.doMove(drop)
      if (!position.checked) continue
      const take = position.createMove(first.to, square)
      if (take && (position.isValidMove(take) || position.isValidMove(take.withPromote()))) {
        const reply = formatMoveTitle(after, drop)
        return `${reply}の王手なら、${label(first.to)}の${name(take.pieceType)}でその駒を取れます。`
      }
    }
  }
  return ""
}

function formatReach(origin: Square, squares: NonEmpty<Square>) {
  const sameFile = squares.every((square) => square.file === origin.file)
  if (sameFile && squares.length >= 3)
    return `${label(origin)[0]}筋の${label(squares[0])}〜${label(squares.at(-1)!)}`
  return squares.slice(0, MAX_DISPLAYED_SQUARES).map(label).join("・")
}

function difference(line: Line, alternative: Line) {
  const uniqueEffects = [...line.effects].filter((effect) => !alternative.effects.has(effect))
  if (uniqueEffects.length) return `${uniqueEffects.slice(0, MAX_DISPLAYED_EFFECTS).join("・")}。`
  const tactic = divergence(line, alternative)
  if (tactic) return tactic
  const uniqueSquares = line.reach.filter(
    (square) =>
      !alternative.reach.some((other) => other.equals(square)) &&
      !square.equals(alternative.first.to),
  )
  if (!isNonEmpty(uniqueSquares)) return ""
  const defense = cover(line, uniqueSquares)
  if (defense) return defense
  const origin = line.first.to
  const piece = line.after.board.at(origin)!
  return `${label(origin)}の${name(piece.type)}は${formatReach(origin, uniqueSquares)}に利きます。`
}

export function compareLines(root: Position, lines: unknown) {
  const descriptions = validateLines(lines).map((line) => describeLine(root, line))
  const [first, second] = descriptions
  if (!first || !second) throw Error("Invalid comparison")
  const common = [...first.effects].filter((effect) =>
    descriptions.every((line) => line.effects.has(effect)),
  )
  return {
    common: common.slice(0, MAX_DISPLAYED_EFFECTS),
    rows: descriptions.map((line, index) => ({
      title: line.title,
      note: difference(line, index === 0 ? second : first),
      line: line.steps.map((step) => step.text),
    })),
  }
}
