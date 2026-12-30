import { isNonEmpty } from "../../../shared/arrays.ts"
import type { Score } from "../../../shared/types/contracts.ts"
import { explainLine } from "../../domain/hints.ts"
import { Position, formatMove } from "tsshogi"

export const sfen =
  "lnsgkgsnl/1r5b1/pppppp1pp/6p2/9/2P6/PP1PPPPPP/1B5R1/LNSGKGSNL b - 3"
export const depth = 8
export const count = 3

export function parseInfo(line: string) {
  if (
    !line.startsWith("info ") ||
    /\b(string|upperbound|lowerbound)\b/.test(line)
  )
    return
  const d = line.match(/\bdepth (\d+)\b/)
  const rank = line.match(/\bmultipv (\d+)\b/)?.[1] ?? "1"
  const score = line.match(/\bscore (cp|mate) ([+-]?\d+|[+-])(?= |$)/)
  const moves = line.match(/\bpv (.+)$/)
  if (!d?.[1] || !rank || !score?.[2] || !moves?.[1]) return
  const pv = moves[1].trim().split(/\s+/)
  if (!isNonEmpty(pv) || !pv[0]) return
  const raw = score[2]
  if (score[1] === "cp" && !Number.isInteger(Number(raw))) return
  return {
    depth: Number(d[1]),
    rank: Number(rank),
    score: (score[1] === "cp"
      ? { type: "cp", value: Number(raw) }
      : {
          type: "mate",
          value: raw === "+" || raw === "-" ? raw : Number(raw),
        }) satisfies Score,
    pv,
  }
}

export function replay(pv: string[], start = sfen) {
  const position = Position.newBySFEN(start)!
  return pv.map((usi) => {
    const move = position.createMoveByUSI(usi)
    if (!move || !position.isValidMove(move))
      throw new Error("Illegal PV move: " + usi)
    const label = formatMove(position, move)
    position.doMove(move)
    return label
  })
}

export function summarize(
  lines: string[],
  bestmove: string,
  start = sfen,
  limit = count,
) {
  const rows = new Map<number, NonNullable<ReturnType<typeof parseInfo>>>()
  for (const line of lines) {
    const row = parseInfo(line)
    if (row && row.depth <= depth) rows.set(row.rank, row)
  }
  const ranked = Array.from({ length: limit }, (_, i) => {
    const row = rows.get(i + 1)
    if (!row || row.depth !== rows.get(1)?.depth)
      throw new Error("Incomplete MultiPV")
    const notation = replay(row.pv, start)
    if (!isNonEmpty(notation)) throw new Error("Empty PV")
    return {
      ...row,
      move: row.pv[0],
      notation,
    }
  })
  const candidates = ranked.map((row) => ({
    ...row,
    ...explainLine(
      start,
      row.pv,
      ranked.filter((other) => other !== row),
    ),
  }))
  if (
    !isNonEmpty(candidates) ||
    candidates[0].move !== bestmove ||
    new Set(candidates.map((c) => c.move)).size !== limit
  )
    throw new Error("Inconsistent MultiPV")
  return {
    sfen: start,
    sideToMove: Position.newBySFEN(start)!.color,
    scorePerspective: "sideToMove",
    bestmove,
    candidates,
  }
}
