import type {
  AnalysisResult,
  Candidate,
  Evaluation,
  Facts,
} from "../contracts.ts"

export type Evidence = Omit<Facts, "plans"> & {
  plans: (Facts["plans"][number] & { reply?: Candidate; terminal?: string })[]
  threat?: Candidate
}
export type Analysis = AnalysisResult & { evidence?: Evidence; score?: never }
export type Balance =
  Analysis | (Evaluation & { candidates?: never; evidence?: never })
export type Trial = {
  move: string
  label: string
  reason: string
  before?: Analysis
  reply?: Candidate
  trial: boolean
  otherTurn: boolean
}
export type Review = { pair: Trial[]; parent: { ply: number; moves: string[] } }
export type Mode = "game" | "dojo"
export type Session = {
  kif: string
  ply: number
  variation: string[]
  reverse: boolean
  trials: Map<string, Trial[]>
  analyses: Map<string, Balance>
}
