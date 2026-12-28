import type { readGame } from "./kif.ts"
import type { summarize } from "./analysis.ts"
import type { positionNotes } from "./positionNotes.ts"
import type { compareLines } from "./compare.ts"
import type { outlookFacts, lineEvidence } from "./outlook.ts"

export type Score =
  { type: "cp"; value: number } | { type: "mate"; value: number | "+" | "-" }
export type Game = ReturnType<typeof readGame>
export type Candidate = ReturnType<typeof summarize>["candidates"][number]
export type PositionResult = {
  sfen: string
  labels: string[]
  lastReason: string | null
  legal: string[]
  notes: ReturnType<typeof positionNotes>
}
export type Comparison = ReturnType<typeof compareLines>
export type Facts = ReturnType<typeof outlookFacts> & {
  events: ReturnType<typeof lineEvidence>
}
export type Evaluation = { score?: Score; terminal?: string }
export type AnalysisResult = {
  candidates: Candidate[]
  trends: string[]
  terminal?: string
}
export type Search = {
  variation: string[]
  otherTurn?: boolean
  scoreOnly?: boolean
}
export type Options = Search & {
  positionOnly?: boolean
  compareLines?: string[][]
  outlookMoves?: string[]
  outlookLine?: string[]
}
