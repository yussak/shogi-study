import {
  Color,
  PieceType,
  Position,
  Square,
  handPieceTypes,
  reverseColor,
  pieceTypeToStringForMove as name,
} from "tsshogi"
import { label } from "../../shared/moveIntent.ts"
import { adjacent, relativeSquare } from "./coordinates.ts"

const OPENING_PLY_LIMIT = 25
const LATE_GAME_PLY = 60

const side = (c: Color) => (c === Color.BLACK ? "先手" : "後手")

function inventory(position: Position) {
  const counts = new Map(handPieceTypes.map((t) => [t, position.blackHand.count(t)]))
  for (const s of position.board.listSquaresByColor(Color.BLACK)) {
    const type = position.board.at(s)!.unpromoted().type
    if (counts.has(type)) counts.set(type, counts.get(type)! + 1)
  }
  return counts
}

// Captures transfer ownership. Compare with the KIF start to allow handicaps.
function material(position: Position, start: Position) {
  const before = inventory(start)
  const now = inventory(position)
  const gains: Record<Color, string[]> = { black: [], white: [] }
  for (const type of handPieceTypes) {
    const delta = now.get(type)! - before.get(type)!
    if (delta)
      gains[delta > 0 ? Color.BLACK : Color.WHITE].push(name(type) + Math.abs(delta) + "枚")
  }
  return (
    [Color.BLACK, Color.WHITE]
      .filter((c) => gains[c].length)
      .map((c) => side(c) + "は" + gains[c].join("・") + "増")
      .join("、") || "開始時から駒の増減はありません。"
  )
}

function shelter(position: Position, c: Color) {
  const king = position.board.findKing(c)
  if (!king) return
  const near = Square.all.filter((square) => adjacent(square, king))
  const guards = near.filter((s) => {
    const piece = position.board.at(s)
    return piece?.color === c && (piece.type === PieceType.GOLD || piece.type === PieceType.SILVER)
  })
  const pressure = near.filter((s) => position.board.hasPower(s, reverseColor(c)))
  return { guards: guards.length, pressure: pressure.length }
}

// 歩以外を優先し、同じ優先度なら盤上の順を保つ。
function undefendedPiece(position: Position) {
  const loose = position.board
    .listSquaresByColor(position.color)
    .filter(
      (s) =>
        position.board.at(s)!.type !== PieceType.KING &&
        position.board.hasPower(s, reverseColor(position.color)) &&
        !position.board.hasPower(s, position.color),
    )
  return loose.find((square) => position.board.at(square)?.type !== PieceType.PAWN) ?? loose[0]
}

function advancedRookPawn(position: Position) {
  const enemy = reverseColor(position.color)
  const rook = relativeSquare(enemy, 2, 8)
  const pawn = relativeSquare(enemy, 2, 6)
  const isEnemy = (square: Square, type: PieceType) => {
    const piece = position.board.at(square)
    return piece?.color === enemy && piece.type === type
  }
  if (
    isEnemy(rook, PieceType.ROOK) &&
    isEnemy(pawn, PieceType.PAWN) &&
    !position.board.at(relativeSquare(enemy, 2, 7)) &&
    !position.board.at(relativeSquare(enemy, 2, 5))
  )
    return pawn
}

export function positionNotes(position: Position, start: Position, ply: number, hasMoves: boolean) {
  const mover = side(position.color)
  const kings = [Color.BLACK, Color.WHITE].flatMap((c) => {
    const k = shelter(position, c)
    return k ? [{ ...k, side: side(c) }] : []
  })
  const focus = undefendedPiece(position)
  const own = kings.find((k) => k.side === mover)
  const other = kings.find((k) => k.side !== mover)
  const pressure = own?.pressure ?? 0
  const race = pressure >= 2 && (other?.pressure ?? 0) >= 1
  const phase =
    !hasMoves ||
    race ||
    pressure >= 3 ||
    (ply >= LATE_GAME_PLY && kings.some((k) => k.pressure >= 3))
      ? "終盤"
      : ply < OPENING_PLY_LIMIT && kings.every((k) => k.pressure === 0)
        ? "序盤"
        : "中盤"
  let point
  let question = ""
  if (!hasMoves)
    point = position.checked ? mover + "玉は詰んでいます。" : mover + "に合法手がありません。"
  else if (position.checked) {
    point = mover + "玉に王手がかかっています。"
    question = "王手をかけた駒を取る、玉を逃がす、合駒をする。このうち可能な手はどれでしょう？"
  } else if (race) {
    point = "双方の玉の周囲に相手の利きが届いています。"
    question =
      "王手をかけて相手に応じさせる手と、自玉を攻めている駒を取り除く手を比べてみましょう。"
  } else if (focus) {
    point =
      mover +
      "の" +
      label(focus) +
      "の" +
      name(position.board.at(focus)!.type) +
      "に相手の利きが届き、味方の利きがありません。"
    question = "逃がす手と、別の駒で守る手を探しましょう。取らせて攻めるなら、次に何ができますか？"
  } else if (pressure >= 2) {
    point = mover + "玉の周囲" + pressure + "マスに相手の利きが届いています。"
    question =
      "次に王手を受けたらどこへ逃げられますか？ 逃げ道を作る手と攻め駒を狙う手を探しましょう。"
  } else {
    const pawn = advancedRookPawn(position)
    if (pawn) {
      point =
        side(reverseColor(position.color)) +
        "は飛車先を" +
        label(pawn) +
        "まで伸ばしています。次に" +
        label(new Square(pawn.file, 5)) +
        "歩と進む余地があります。"
      question =
        "飛車先を受ける準備をしますか？ それとも、角や飛車を使って先に攻めの形を作りますか？"
    } else if (phase === "序盤") {
      point = "まだ双方の玉の周囲に相手の利きは届いていません。"
      question = "角の通り道と飛車の前を見て、どの歩を動かすと大駒が働くか考えましょう。"
    } else {
      point = mover + "の駒で、相手の利きだけが届いている駒はありません。"
      question = "相手の次の一手を予想してみましょう。先に受ける必要がありますか？"
    }
  }
  return { mover, phase, point, question, material: material(position, start), kings }
}

type Candidate = {
  move: string
  pv: string[]
  notation: string[]
  score: { type: string; value: string | number }
}

export function trends(position: Position, candidates: Candidate[]) {
  const notes: string[] = []
  if (candidates.length < 2) return notes
  const moves = candidates.map((c) => position.createMoveByUSI(c.move)!)
  const total = moves.length + "候補のうち"
  const captures = moves.filter((m) => m.capturedPieceType).length
  const origins = new Map<string, { square: Square; type: PieceType; count: number }>()
  for (const move of moves) {
    if (!(move.from instanceof Square)) continue
    const key = move.from.usi
    const entry = origins.get(key)
    if (entry) entry.count++
    else origins.set(key, { square: move.from, type: move.pieceType, count: 1 })
  }
  const same = [...origins.values()].find((entry) => entry.count >= 2)
  if (same) {
    notes.push(
      total +
        same.count +
        "手が" +
        label(same.square) +
        "の" +
        name(same.type) +
        "を動かす手です。",
    )
  } else if (captures >= 2) notes.push(total + captures + "手が駒を取る手です。")
  const replies = candidates.map((c) => c.pv[1]).filter(Boolean)
  const common = replies.find((r, i) => replies.indexOf(r) !== i)
  const example = candidates.find(
    (c) => c.pv[1] === common && c.notation[1] && !c.notation[1].includes("同"),
  )
  if (common && example)
    notes.push(
      total +
        replies.filter((r) => r === common).length +
        "手に対し、相手の応手例は" +
        example.notation[1] +
        "です。",
    )
  const [a, b] = candidates.map((c) => c.score)
  if (a?.type === "cp" && b?.type === "cp")
    notes.push(
      "第1候補と第2候補の評価差は" + Math.abs(Number(a.value) - Number(b.value)) + "点です。",
    )
  return notes
}
