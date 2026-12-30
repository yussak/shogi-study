import {
  Color,
  Position,
  Square,
  handPieceTypes,
  reverseColor,
  pieceTypeToStringForMove as name,
} from "tsshogi"
import { label } from "./hints.ts"

const side = (c: Color) => (c === Color.BLACK ? "先手" : "後手")

function inventory(p: Position) {
  const counts = new Map(handPieceTypes.map((t) => [t, p.blackHand.count(t)]))
  for (const s of p.board.listSquaresByColor(Color.BLACK)) {
    const type = p.board.at(s)!.unpromoted().type
    if (counts.has(type)) counts.set(type, counts.get(type)! + 1)
  }
  return counts
}

// Captures transfer ownership. Compare with the KIF start to allow handicaps.
function material(p: Position, start: Position) {
  const before = inventory(start)
  const now = inventory(p)
  const gains = { black: [] as string[], white: [] as string[] }
  for (const type of handPieceTypes) {
    const delta = now.get(type)! - before.get(type)!
    if (delta)
      gains[delta > 0 ? "black" : "white"].push(
        name(type) + Math.abs(delta) + "枚",
      )
  }
  return (
    [Color.BLACK, Color.WHITE]
      .filter((c) => gains[c].length)
      .map((c) => side(c) + "は" + gains[c].join("・") + "増")
      .join("、") || "開始時から駒の増減はありません。"
  )
}

function shelter(p: Position, c: Color) {
  const king = p.board.findKing(c)
  if (!king) return
  const near = Square.all.filter(
    (s) =>
      !s.equals(king) &&
      Math.abs(s.file - king.file) <= 1 &&
      Math.abs(s.rank - king.rank) <= 1,
  )
  const guards = near.filter((s) => {
    const piece = p.board.at(s)
    return (
      piece?.color === c && (piece.type === "gold" || piece.type === "silver")
    )
  })
  const pressure = near.filter((s) => p.board.hasPower(s, reverseColor(c)))
  return { guards: guards.length, pressure: pressure.length }
}

export function positionNotes(
  p: Position,
  start: Position,
  ply: number,
  hasMoves: boolean,
) {
  const mover = side(p.color)
  const kings = [Color.BLACK, Color.WHITE].flatMap((c) => {
    const k = shelter(p, c)
    return k ? [{ ...k, side: side(c) }] : []
  })
  const loose = p.board
    .listSquaresByColor(p.color)
    .filter(
      (s) =>
        p.board.at(s)!.type !== "king" &&
        p.board.hasPower(s, reverseColor(p.color)) &&
        !p.board.hasPower(s, p.color),
    )
  loose.sort(
    (a, b) =>
      Number(p.board.at(a)!.type === "pawn") -
      Number(p.board.at(b)!.type === "pawn"),
  )
  const focus = loose[0]
  const own = kings.find((k) => k.side === mover)
  const other = kings.find((k) => k.side !== mover)
  const pressure = own?.pressure ?? 0
  const race = pressure >= 2 && (other?.pressure ?? 0) >= 1
  const phase =
    !hasMoves ||
    race ||
    pressure >= 3 ||
    (ply >= 60 && kings.some((k) => k.pressure >= 3))
      ? "終盤"
      : ply < 25 && kings.every((k) => k.pressure === 0)
        ? "序盤"
        : "中盤"
  let point
  let question = ""
  if (!hasMoves)
    point = p.checked
      ? mover + "玉は詰んでいます。"
      : mover + "に合法手がありません。"
  else if (p.checked) {
    point = mover + "玉に王手がかかっています。"
    question =
      "王手をかけた駒を取る、玉を逃がす、合駒をする。このうち可能な手はどれでしょう？"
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
      name(p.board.at(focus)!.type) +
      "に相手の利きが届き、味方の利きがありません。"
    question =
      "逃がす手と、別の駒で守る手を探しましょう。取らせて攻めるなら、次に何ができますか？"
  } else if (pressure >= 2) {
    point = mover + "玉の周囲" + pressure + "マスに相手の利きが届いています。"
    question =
      "次に王手を受けたらどこへ逃げられますか？ 逃げ道を作る手と攻め駒を狙う手を探しましょう。"
  } else {
    const rook = p.color === Color.WHITE ? new Square(2, 8) : new Square(8, 2)
    const pawn = new Square(rook.file, p.color === Color.WHITE ? 6 : 4)
    const enemy = (s: Square, type: string) =>
      p.board.at(s)?.color !== p.color && p.board.at(s)?.type === type
    if (
      enemy(rook, "rook") &&
      enemy(pawn, "pawn") &&
      !p.board.at(new Square(rook.file, (rook.rank + pawn.rank) / 2)) &&
      !p.board.at(new Square(rook.file, 5))
    ) {
      point =
        side(reverseColor(p.color)) +
        "は飛車先を" +
        label(pawn) +
        "まで伸ばしています。次に" +
        label(new Square(rook.file, 5)) +
        "歩と進む余地があります。"
      question =
        "飛車先を受ける準備をしますか？ それとも、角や飛車を使って先に攻めの形を作りますか？"
    } else if (phase === "序盤") {
      point = "まだ双方の玉の周囲に相手の利きは届いていません。"
      question =
        "角の通り道と飛車の前を見て、どの歩を動かすと大駒が働くか考えましょう。"
    } else {
      point = mover + "の駒で、相手の利きだけが届いている駒はありません。"
      question =
        "相手の次の一手を予想してみましょう。先に受ける必要がありますか？"
    }
  }
  return { mover, phase, point, question, material: material(p, start), kings }
}

type Candidate = {
  move: string
  pv: string[]
  notation: string[]
  score: { type: string; value: string | number }
}

export function trends(p: Position, candidates: Candidate[]) {
  const notes: string[] = []
  if (candidates.length < 2) return notes
  const moves = candidates.map((c) => p.createMoveByUSI(c.move)!)
  const total = moves.length + "候補のうち"
  const captures = moves.filter((m) => m.capturedPieceType).length
  const same = moves.find(
    (m) =>
      m.from instanceof Square &&
      moves.filter(
        (n) => n.from instanceof Square && n.from.equals(m.from as Square),
      ).length >= 2,
  )
  if (same && same.from instanceof Square) {
    const from = same.from
    const count = moves.filter(
      (m) => m.from instanceof Square && m.from.equals(from),
    ).length
    notes.push(
      total +
        count +
        "手が" +
        label(from) +
        "の" +
        name(same.pieceType) +
        "を動かす手です。",
    )
  } else if (captures >= 2)
    notes.push(total + captures + "手が駒を取る手です。")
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
      "第1候補と第2候補の評価差は" +
        Math.abs(Number(a.value) - Number(b.value)) +
        "点です。",
    )
  return notes
}
