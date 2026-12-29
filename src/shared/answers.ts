import { Position, formatMove } from "tsshogi"

export type Answer = {
  file: string
  rank: string
  piece: string
  suffix: string
}
export const blank = (): Answer[] =>
  Array.from({ length: 3 }, () => ({
    file: "",
    rank: "",
    piece: "",
    suffix: "",
  }))
export const complete = (answers: Answer[]) =>
  answers.length === 3 &&
  answers.every(
    (a, i) => a.piece && (a.file === "同" ? i > 0 : a.file && a.rank),
  )

// 棋譜の「同」を直前の着手先に戻す。打の省略は盤上からも動ける場合には認めない。
export function prefixLength(
  puzzle: { sfen: string; line: string[] },
  answers: Answer[],
) {
  const pos = Position.newBySFEN(puzzle.sfen)!
  let last = ""
  for (const [i, usi] of puzzle.line.entries()) {
    const a = answers[i]
    if (!a) return i
    const move = pos.createMoveByUSI(usi)!
    const dest = a.file === "同" ? last : a.file + a.rank
    const actual = dest + a.piece + a.suffix
    const expected = formatMove(pos, move, { compatible: true }).slice(1)
    if (
      actual !== expected &&
      !(usi.includes("*") && actual === expected + "打")
    )
      return i
    last = dest
    pos.doMove(move)
  }
  return puzzle.line.length
}

export function dayKey(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-")
}
export function dailyIndex(day: string, count: number) {
  // 旧版の6問分の割り当てを変えず、次の周から第7問以降に続ける。
  const days = Date.parse(day + "T00:00:00Z") / 86400000
  const firstNew = Date.UTC(2027, 0, 2) / 86400000
  return days < firstNew
    ? days % Math.min(6, count)
    : (days - firstNew + 6) % count
}
