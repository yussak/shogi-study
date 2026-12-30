import type {
  AnalysisResult,
  Candidate,
  Evaluation,
  PositionResult,
  Facts,
} from "../../shared/types/contracts.ts"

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

export function analysisKey(n: number, moves: string[], otherTurn = false) {
  return [n, ...moves, otherTurn].join("/")
}

export function createStudyCache() {
  const positions = new Map<string, PositionResult>()
  const analyses = new Map<string, Balance>()
  const trials = new Map<string, Trial[]>()
  function remember(key: string, result: Balance) {
    analyses.set(key, result)
    if (analyses.size > 100) analyses.delete(analyses.keys().next().value!)
  }
  return {
    clear() {
      positions.clear()
      analyses.clear()
      trials.clear()
    },
    position(key: string) {
      return positions.get(key)
    },
    savePosition(key: string, position: PositionResult) {
      positions.set(key, position)
      if (positions.size > 32) positions.delete(positions.keys().next().value!)
    },
    candidates(key: string) {
      const data = analyses.get(key)
      return data?.candidates ? data : undefined
    },
    balance(key: string) {
      return analyses.get(key) ?? analyses.get("score/" + key)
    },
    saveAnalysis(key: string, data: Analysis) {
      analyses.delete("score/" + key)
      remember(key, data)
    },
    saveScore(key: string, result: Evaluation) {
      remember("score/" + key, result)
    },
    invalidate(key: string) {
      analyses.delete(key)
    },
    recordTrial(key: string, entry: Trial) {
      const other = trials.get(key)?.find((item) => item.move !== entry.move)
      const pair = other ? [entry, other] : [entry]
      trials.set(key, pair)
      if (trials.size > 256) trials.delete(trials.keys().next().value!)
      return pair
    },
  }
}
