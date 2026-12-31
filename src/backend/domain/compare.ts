import {
  Position,
  Square,
  formatMove,
  pieceTypeToStringForMove as name,
} from "tsshogi"
import { attacks } from "./attacks.ts"
import { label } from "./hints.ts"

function describe(root: Position, line: string[]) {
  const p = root.clone()
  if (!line[0]) throw Error("Empty line")
  const first = p.createMoveByUSI(line[0])
  if (!first || first.usi !== line[0] || !p.isValidMove(first))
    throw Error("Invalid move")
  const notation = formatMove(root, first)
  const title =
    notation + (line[0].includes("*") && !notation.endsWith("打") ? "打" : "")
  p.doMove(first)
  const effects = new Set<string>()
  if (p.checked) effects.add("王手をかける")
  if (first.capturedPieceType)
    effects.add(
      label(first.to) + "の" + name(first.capturedPieceType) + "を取る",
    )
  const reach = Square.all.filter((s) =>
    attacks(p, first.to, s),
  )
  for (const square of reach) {
    const target = p.board.at(square)
    if (target && target.type !== "king")
      effects.add(
        label(square) +
          "の" +
          name(target.type) +
          (target.color === root.color ? "を守る" : "を狙う"),
      )
  }
  const after = p.clone()
  const steps = line.slice(1).map((usi) => {
    const m = p.createMoveByUSI(usi)
    if (!m || m.usi !== usi || !p.isValidMove(m)) throw Error("Invalid line")
    const text = formatMove(p, m)
    p.doMove(m)
    return {
      usi,
      text,
      sfen: p.sfen,
      check: p.checked,
      captured: m.capturedPieceType,
    }
  })
  return { title, effects, reach, after, steps, first }
}
type Line = ReturnType<typeof describe>

// Replay an actual continuation from the alternative position. If the same
// piece started elsewhere, allow it to reach the same destination from there.
function divergence(a: Line, b: Line) {
  if (a.first.pieceType !== b.first.pieceType) return ""
  const other = b.after.clone()
  let from: string | undefined = a.first.to.usi
  for (const [i, step] of a.steps.entries()) {
    const moved = from !== undefined && i % 2 === 1 && step.usi.startsWith(from)
    const usi = moved ? b.first.to.usi + step.usi.slice(2) : step.usi
    const m = other.createMoveByUSI(usi)
    if (!m || !other.isValidMove(m)) {
      const previous = a.steps[i - 1]
      return (
        (previous ? previous.text + "の後の" : "") +
        step.text +
        "は、" +
        b.title +
        "の形では同じように指せません。"
      )
    }
    if (moved) from = undefined
    if (step.captured && !m.capturedPieceType)
      return (
        step.text +
        "で" +
        name(step.captured) +
        "を取れますが、" +
        b.title +
        "の形では取れません。"
      )
    other.doMove(m)
    if (step.check && !other.checked)
      return (
        step.text +
        "が王手になります。" +
        b.title +
        "の形では王手になりません。"
      )
    if (other.sfen === step.sfen) break
  }
  return ""
}

// Only show a defensive possibility if both the checking drop and the
// recapture with the moved piece are legal, including pins and promotion.
function cover(a: Line, distinct: Square[]) {
  for (const sq of distinct) {
    if (a.after.board.at(sq)) continue
    for (const { type, count } of a.after.hand(a.after.color).counts) {
      if (!count) continue
      const p = a.after.clone()
      const drop = p.createMove(type, sq)
      if (!drop || !p.isValidMove(drop)) continue
      const reply = formatMove(p, drop)
      p.doMove(drop)
      if (!p.checked) continue
      const take = p.createMove(a.first.to, sq)
      if (take && (p.isValidMove(take) || p.isValidMove(take.withPromote()))) {
        return (
          reply +
          (reply.endsWith("打") ? "" : "打") +
          "の王手なら、" +
          label(a.first.to) +
          "の" +
          name(p.board.at(a.first.to)!.type) +
          "でその駒を取れます。"
        )
      }
    }
  }
  return ""
}

function difference(a: Line, b: Line) {
  const unique = [...a.effects].filter((e) => !b.effects.has(e))
  if (unique.length) return unique.slice(0, 2).join("・") + "。"
  const tactic = divergence(a, b)
  if (tactic) return tactic
  const distinct = a.reach.filter(
    (s) => !b.reach.some((t) => t.equals(s)) && !s.equals(b.first.to),
  )
  if (distinct[0]) {
    const defense = cover(a, distinct)
    if (defense) return defense
    const file = distinct.every((s) => s.file === a.first.to.file)
    const points =
      file && distinct.length >= 3
        ? label(a.first.to)[0] +
          "筋の" +
          label(distinct[0]) +
          "〜" +
          label(distinct.at(-1)!)
        : distinct.slice(0, 3).map(label).join("・")
    return (
      label(a.first.to) +
      "の" +
      name(a.after.board.at(a.first.to)!.type) +
      "は" +
      points +
      "に利きます。"
    )
  }
  return ""
}

export function compareLines(root: Position, lines: unknown) {
  if (
    !Array.isArray(lines) ||
    lines.length < 2 ||
    lines.length > 3 ||
    !lines.every(
      (l) =>
        Array.isArray(l) &&
        l.length &&
        l.length <= 16 &&
        l.every(
          (m) =>
            typeof m === "string" &&
            /^[1-9PLNSGBR][a-i*][1-9][a-i]\+?$/.test(m),
        ),
    ) ||
    new Set(lines.map((l) => l[0])).size !== lines.length
  )
    throw Error("Invalid comparison")
  const all = lines.map((l) => describe(root, l))
  const [first, second] = all
  if (!first || !second) throw Error("Invalid comparison")
  const common = [...first.effects].filter((e) =>
    all.every((a) => a.effects.has(e)),
  )
  return {
    common: common.slice(0, 2),
    rows: all.map((a, i) => {
      const b = i ? first : second
      return {
        title: a.title,
        note: difference(a, b),
        line: a.steps.map((s) => s.text),
      }
    }),
  }
}
