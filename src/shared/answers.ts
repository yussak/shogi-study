import {
  Position,
  formatMove,
  Color,
  parseMoves,
  isPromotable,
  promotedPieceType,
  stringToPieceType,
  pieceTypeToSFEN,
  type Move,
} from "tsshogi"

export type Answer = {
  file: string
  rank: string
  piece: string
  suffix: string
}
export const blank = (depth = 3): Answer[] =>
  Array.from({ length: depth }, () => ({
    file: "",
    rank: "",
    piece: "",
    suffix: "",
  }))
export const complete = (answers: Answer[], depth = 3) =>
  answers.length === depth &&
  answers.every(
    (a, i) => a.piece && (a.file === "同" ? i > 0 : a.file && a.rank),
  )

// 初形のコピーに入力済みの手だけを反映する。入力途中なら直前までの局面を使う。
export function pieceChoices(sfen: string, answers: Answer[]) {
  const pos = Position.newBySFEN(sfen)!
  let last: Move | undefined
  let replay = true
  const pending = [new Set<string>(), new Set<string>()] as const
  return answers.map(({ file, rank, piece, suffix }, i) => {
    const side = i % 2 === 0 ? Color.BLACK : Color.WHITE
    const codes = new Set(pending[side === Color.BLACK ? 0 : 1])
    for (const square of pos.board.listSquaresByColor(side))
      codes.add(pieceTypeToSFEN(pos.board.at(square)!.type))
    for (const { type, count } of pos.hand(side).counts)
      if (count) codes.add(pieceTypeToSFEN(type))
    if (replay && i < answers.length - 1) {
      if (!piece || !file || (file !== "同" && !rank)) replay = false
      else {
        const [[move], error] = parseMoves(
          pos,
          file + rank + piece + suffix,
          last,
        )
        if (error || !move || !pos.doMove(move)) replay = false
        else last = move
      }
    }
    // 空欄や非合法手の先でも、入力した成駒を同じ手番の候補に残す。
    // 再生できる手順では、取られた成駒も含めて実際の局面を優先する。
    if (!replay && suffix === "成") {
      const type = stringToPieceType(piece)
      if (type && isPromotable(type) && codes.has(pieceTypeToSFEN(type)))
        pending[side === Color.BLACK ? 0 : 1].add(pieceTypeToSFEN(promotedPieceType(type)))
    }
    return codes
  })
}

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
