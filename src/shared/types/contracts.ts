import type { NonEmpty } from "../arrays.ts"

export type Score =
  { type: "cp"; value: number } | { type: "mate"; value: number | "+" | "-" }
export type Game = {
  frames: NonEmpty<{ sfen: string; label: string; move: string }>
  result: string
}
export type Candidate = {
  purpose: string
  reason: string
  depth: number
  rank: number
  score: Score
  pv: NonEmpty<string>
  move: string
  notation: NonEmpty<string>
}
export type PositionResult = {
  sfen: string
  labels: string[]
  lastReason: string | null
  legal: string[]
  notes: {
    mover: string
    phase: string
    point: string
    question: string
    material: string
    kings: { guards: number; pressure: number; side: string }[]
  }
}
export type Comparison = {
  common: string[]
  rows: { title: string; note: string; line: string[] }[]
}
type SideFacts = {
  hand: string
  material: number
  reach: number
  targets: string[]
  guards: number
  escapes: number
  attackers: string[]
}
export type Facts = {
  checked: boolean
  black: SideFacts
  white: SideFacts
  plans: {
    move: string
    notation: string
    kind: string
    effect: string
    rank: number
    check: boolean
    cleared?: string
  }[]
  events: { side: string; move: string; capture: string; check: boolean }[]
}
// score.type が mate なら詰みの予測、terminal が mate なら既に詰み。
export type Terminal = "mate" | "noMoves"
export type Evaluation = { candidates?: never } & (
  | { terminal?: never; score: Score }
  | { terminal: Terminal; score?: never }
)

export type AnalysisResult = {
  score?: never
  reviewReason?: string
  trends: string[]
} & (
  | { terminal?: never; candidates: NonEmpty<Candidate> }
  | { terminal: Terminal; candidates: [] }
)
// 変数経由でも別の処理のオプションを混ぜられないよう、未使用の指定を禁止する。
type NoLines = { compareLines?: never; outlookMoves?: never; outlookLine?: never }
type NoFlags = { positionOnly?: false; scoreOnly?: false }

type BaseOptions = {
  variation: string[]
  otherTurn?: boolean
}
export type Search = BaseOptions & NoLines & {
  positionOnly?: false
  scoreOnly?: boolean
}
export type Options =
  | Search
  | (BaseOptions & NoLines & { positionOnly: true; scoreOnly?: false })
  | (BaseOptions & NoFlags & {
      compareLines: string[][]
      outlookMoves?: never
      outlookLine?: never
    })
  | (BaseOptions & NoFlags & {
      compareLines?: never
      outlookMoves: string[]
      outlookLine: string[]
    })
