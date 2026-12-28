import type {
  Evaluation,
  AnalysisResult,
} from "../../shared/types/contracts.ts"
import { trends } from "../domain/positionNotes.ts"
import { analyze } from "../infrastructure/engine/engine.ts"
import type { Study } from "./game.ts"

let busy = false
export function runAnalysis(
  start?: string,
  moves?: string[],
  current?: string,
  scoreOnly = false,
) {
  if (busy) return undefined
  busy = true
  return analyze(start, moves, current, scoreOnly).finally(() => {
    busy = false
  })
}

export async function analyzePosition(
  { game, ply, branch }: Study,
  scoreOnly: boolean,
) {
  const data = branch.engineStart
    ? await runAnalysis(
        branch.engineStart,
        branch.engineMoves,
        branch.sfen,
        scoreOnly,
      )
    : await runAnalysis(
        game.frames[0].sfen,
        game.frames
          .slice(1, ply + 1)
          .map((f) => f.move)
          .concat(branch.history),
        branch.sfen,
        scoreOnly,
      )
  if (!data) return undefined
  if (scoreOnly)
    return {
      score: data.candidates[0]?.score,
      terminal: "terminal" in data ? data.terminal : undefined,
    } satisfies Evaluation
  return {
    ...data,
    trends: trends(branch.position, data.candidates),
  } satisfies AnalysisResult
}
