import { legalMoves } from "./kif.ts"
import {
  unpromotedPieceType,
  Position,
  Square,
  pieceTypeToStringForMove as name,
} from "tsshogi"

export function label(s: Square) {
  return "０１２３４５６７８９"[s.file] + "〇一二三四五六七八九"[s.rank]
}

// Explain observable changes, independently of the engine's score.
export function hint(sfen: string, usi: string) {
  return explainMove(sfen, usi).reason
}

export function explainMove(sfen: string, usi: string, reply?: string) {
  const p = Position.newBySFEN(sfen)!
  const m = p.createMoveByUSI(usi)!
  const side = p.color
  const checked = p.checked
  const before = new Set(Square.all.filter((s) => p.board.hasPower(s, side)))
  // Use coordinates relative to the mover so the patterns work on both sides.
  const sq = (f: number, r: number) =>
    side === "black" ? new Square(f, r) : new Square(10 - f, 10 - r)
  const at = (f: number, r: number) => p.board.at(sq(f, r))
  const own = (f: number, r: number, piece: string) =>
    at(f, r)?.color === side && at(f, r)?.sfen.toUpperCase() === piece
  const dest = (f: number, r: number) => m.to.equals(sq(f, r))
  const point = (f: number, r: number) => label(sq(f, r))
  if (!checked && !m.capturedPieceType && m.from instanceof Square) {
    if (
      m.pieceType === "gold" &&
      dest(7, 8) &&
      own(8, 7, "P") &&
      own(8, 8, "B")
    )
      return {
        purpose: "飛車先を受ける",
        reason:
          "金で" +
          point(8, 7) +
          "の歩と" +
          point(8, 8) +
          "の角を守ります。相手の飛車先からの攻めに備える手です。",
      }
    if (m.pieceType === "pawn" && dest(7, 6) && own(8, 8, "B") && !at(6, 6)) {
      const exchange =
        [5, 4, 3].every((i) => !at(i, i)) &&
        at(2, 2)?.sfen.toUpperCase() === "B" &&
        at(2, 2)?.color !== side
      return {
        purpose: "角道を開く",
        reason:
          point(8, 8) +
          "の角の通り道を開きます。" +
          (exchange
            ? "相手の" +
              point(2, 2) +
              "の角まで利きが届き、双方が角交換を狙えます。"
            : "角が" + point(6, 6) + "まで動けるようになります。"),
      }
    }
    if (
      m.pieceType === "pawn" &&
      dest(2, 5) &&
      own(2, 8, "R") &&
      !at(2, 7) &&
      !at(2, 4) &&
      at(2, 3)?.color !== side &&
      at(2, 3)?.type === "pawn"
    )
      return {
        purpose: "飛車先を伸ばす",
        reason:
          "飛車の前の歩を伸ばします。次に" +
          point(2, 4) +
          "歩とぶつけ、相手が歩で取れば飛車で取り返す狙いです。",
      }
  }
  p.doMove(m)
  const facts = []
  if (checked) facts.push("自分の玉への王手を解消します。")
  if (m.capturedPieceType)
    facts.push(
      label(m.to) +
        "の" +
        name(m.capturedPieceType) +
        "を取り、" +
        name(unpromotedPieceType(m.capturedPieceType)) +
        "を持ち駒にします。",
    )
  if (m.promote)
    facts.push(
      name(m.pieceType) + "が" + name(p.board.at(m.to)!.type) + "に成ります。",
    )
  if (p.checked) facts.push("相手の玉に王手をかけ、応手を限定します。")
  const added = Square.all.filter(
    (s) => !before.has(s) && p.board.hasPower(s, side),
  )
  const target =
    added.find((s) => p.board.at(s) && p.board.at(s)?.color !== side) ??
    added.find((s) => p.board.at(s))
  if (target && !p.checked) {
    const piece = p.board.at(target)!
    facts.push(
      label(target) +
        "の" +
        name(piece.type) +
        (piece.color === side
          ? "に新しく守りが付きます。"
          : "を新たに攻めます。"),
    )
  }
  if (!facts.length && added.length)
    facts.push(
      added.slice(0, 3).map(label).join("・") +
        "に新しく利きが届きます。相手がその地点を使いにくくなります。",
    )
  const response = reply && p.createMoveByUSI(reply)
  if (response && response.to.equals(m.to) && response.capturedPieceType)
    facts.push(
      "読み筋では、相手は" +
        name(response.pieceType) +
        "で" +
        label(m.to) +
        "の" +
        name(response.capturedPieceType) +
        "を取ります。",
    )

  let purpose = ""
  if (checked) purpose = "王手を防ぐ"
  else if (p.checked) purpose = m.promote ? "成って王手" : "王手"
  else if (m.capturedPieceType) purpose = name(m.capturedPieceType) + "を取る"
  else if (m.promote) purpose = name(p.board.at(m.to)!.type) + "を作る"
  else if (target) {
    const piece = p.board.at(target)!
    purpose = name(piece.type) + (piece.color === side ? "を守る" : "を狙う")
  } else if (added.length) purpose = "利きを広げる"
  return {
    purpose,
    reason:
      facts.join("") ||
      "この手の狙いは特定できませんでした。読み筋で相手の応手を確認してください。",
  }
}

// Summarize milestones in a validated engine line, from the first mover's side.
export function linePlan(start: string, pv: string[], notation: string[]) {
  const p = Position.newBySFEN(start)!
  const side = p.color
  const first = p.createMoveByUSI(pv[0])!
  const gained = first.capturedPieceType && unpromotedPieceType(first.capturedPieceType)
  const initiallyHeld = gained && p.hand(side).count(gained)
  const goals: { priority: number; text: string }[] = []
  let exchange = ""
  for (const [i, usi] of pv.entries()) {
    const move = p.createMoveByUSI(usi)!
    const own = p.color === side
    const defending = p.checked
    const before = p.sfen
    p.doMove(move)
    if (i === pv.length - 1 && p.checked && !legalMoves(p, 1).length)
      return notation[i] + (own ? "まで進むと相手玉が詰みます。" : "で自分の玉が詰むため、この順は危険です。")
    if (i === 1 && move.capturedPieceType && move.to.equals(first.to))
      exchange = notation[i] + "と" + name(move.capturedPieceType) + "を取らせた後、"
    if (!own || !i) continue
    const add = (priority: number, goal: string) =>
      goals.push({ priority, text: notation[i] + "で" + goal + "。" })
    if (i === 2 && move.from === gained && !initiallyHeld) {
      const targets = p.board.listSquaresByColor(p.color)
        .filter(s => p.board.hasPower(s, side) &&
          !p.board.hasPower(s, side, { ignore: move.to }))
        .map(s => label(s) + "の" + name(p.board.at(s)!.type))
      const aim = targets.length ? "、" + targets.join("と") + "を狙います" : "ます"
      goals.push({
        priority: 6,
        text: "初手で得た" + name(gained) + "を" + notation[i] + "と打ち" + aim + "。",
      })
    } else if (p.checked) add(5, "王手をかけ、相手に受けを迫ります")
    else if (move.promote) add(4, name(p.board.at(move.to)!.type) + "を作ります")
    else if (move.capturedPieceType && move.capturedPieceType !== "pawn")
      add(4, name(move.capturedPieceType) + "を取り、持ち駒を増やします")
    else if (defending) add(3, "王手をしのぎます")
    else if (move.pieceType === "king") add(1, "玉を移動します")
    else {
      const intent = explainMove(before, usi)
      if (intent.purpose) goals.push({ priority: 2, text: notation[i] + "と進めます。" + intent.reason })
    }
  }
  const main = [...goals].sort((a, b) => b.priority - a.priority)[0]
  if (!main) return "この手順だけでは、その先の狙いは特定できません。"
  const steps = goals[0] === main ? [main] : [goals[0], main]
  return exchange + steps.map((step) => step.text).join("その後、")
}
