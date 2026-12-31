import { requiredAt } from "../../../shared/arrays.ts"
import { formatMove, Position, pieceTypeToSFEN } from "tsshogi"
import { expect, test } from "vitest"
import {
  blank,
  complete,
  pieceChoices,
  prefixLength,
} from "../../../shared/answers.ts"
import { onePuzzles } from "../../../shared/tsumeOne.ts"
import { fivePuzzles } from "../../../shared/tsumeFive.ts"
import { puzzles } from "../../../shared/tsume.ts"

const moves = [
  ["４一龍", "４一玉", "４二金打"],
  ["１二銀", "１二銀", "３一飛成"],
  ["２三桂", "２三香", "２二銀"],
  ["１二金", "１二玉", "１三龍"],
  ["１一飛打", "１一銀", "２三飛成"],
  ["２三桂", "２三金", "１二銀打"],
]
for (const [i, line] of moves.entries())
  test("第" + (i + 1) + "問の入力", () => {
    const puzzle = requiredAt(puzzles, i)
    const answers = line.map((s) => ({
      file: s.charAt(0),
      rank: s.charAt(1),
      piece: s.charAt(2),
      suffix: s.slice(3),
    }))
    expect(complete(answers)).toBe(true)
    expect(prefixLength(puzzle, answers)).toBe(3)
    const reply = requiredAt(answers, 1)
    reply.file = "同"
    reply.rank = ""
    expect(prefixLength(puzzle, answers)).toBe(3)
    requiredAt(answers, 2).suffix = "不成"
    expect(prefixLength(puzzle, answers)).toBe(2)
    reply.piece = "歩"
    expect(prefixLength(puzzle, answers)).toBe(1)
    requiredAt(answers, 0).file = "９"
    expect(prefixLength(puzzle, answers)).toBe(0)
  })
test("未入力のままでは回答できない", () => {
  expect(complete(blank())).toBe(false)
})

test("全問の手順を入力欄から回答できる", () => {
  for (const puzzle of [...onePuzzles, ...puzzles, ...fivePuzzles]) {
    const pos = Position.newBySFEN(puzzle.sfen)!
    const answers = puzzle.line.map((usi) => {
      const move = pos.createMoveByUSI(usi)!
      const name = formatMove(pos, move, { compatible: true }).slice(1)
      pos.doMove(move)
      expect(name).toMatch(
        /^[１２３４５６７８９][一二三四五六七八九][玉飛角金銀桂香歩龍馬と杏圭全](打|成|不成|右|左|直|上|引|寄)?$/,
      )
      return {
        file: name.charAt(0),
        rank: name.charAt(1),
        piece: name.charAt(2),
        suffix: name.slice(3),
      }
    })
    const choices = pieceChoices(puzzle.sfen, answers)
    const initial = Position.newBySFEN(puzzle.sfen)!
    for (const [i, usi] of puzzle.line.entries()) {
      const move = initial.createMoveByUSI(usi)!
      expect(choices[i]?.has(pieceTypeToSFEN(move.pieceType))).toBe(true)
      initial.doMove(move)
    }
    expect(complete(answers, puzzle.line.length)).toBe(true)
    expect(prefixLength(puzzle, answers)).toBe(puzzle.line.length)
  }
})

test("成駒を取ると元の種類が手駒になり、同玉で取られた駒は消える", () => {
  const answers = blank()
  answers[0] = { file: "２", rank: "二", piece: "飛", suffix: "成" }
  answers[1] = { file: "同", rank: "", piece: "玉", suffix: "" }
  const sfen = "7k1/7+s1/7R1/9/9/9/9/9/9 b G 1"
  const choices = pieceChoices(sfen, answers)
  expect(choices).toEqual([
    new Set(["R", "G"]),
    new Set(["K"]),
    new Set(["G", "S"]),
  ])
  requiredAt(answers, 1).piece = ""
  expect(pieceChoices(sfen, answers)[2]).toEqual(new Set(["+R", "G", "S"]))
})

test("途中の玉の移動が非合法でも、飛成後の自分の手で龍を選べる", () => {
  const puzzle = requiredAt(fivePuzzles, 0)
  const answers = ["２三桂", "２二玉", "３一飛成", "１二玉", "１三龍"].map(
    (s) => ({
      file: s.charAt(0),
      rank: s.charAt(1),
      piece: s.charAt(2),
      suffix: s.slice(3),
    }),
  )
  const choices = pieceChoices(puzzle.sfen, answers)
  expect(choices[3]).not.toContain("+R")
  expect(choices[4]).toContain("+R")
  expect(prefixLength(puzzle, answers)).toBe(1)
  requiredAt(answers, 1).rank = ""
  expect(pieceChoices(puzzle.sfen, answers)[4]).toContain("+R")
  requiredAt(answers, 2).suffix = "不成"
  expect(pieceChoices(puzzle.sfen, answers)[4]).not.toContain("+R")
})

test("3手詰めでも入力途中の成りを次の候補に反映する", () => {
  for (const [piece, code] of Object.entries({
    歩: "+P",
    香: "+L",
    桂: "+N",
    銀: "+S",
    角: "+B",
    飛: "+R",
  })) {
    const answers = blank()
    answers[0] = { file: "", rank: "", piece, suffix: "成" }
    const choices = pieceChoices("8k/9/9/9/9/9/9/9/9 b RBSNLP 1", answers)
    expect(choices[1]).not.toContain(code)
    expect(choices[2]).toContain(code)
  }
})
