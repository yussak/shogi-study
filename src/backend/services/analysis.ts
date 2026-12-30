import type {
  Evaluation,
  AnalysisResult,
} from "../../shared/types/contracts.ts"
import { trends } from "../domain/positionNotes.ts"
import { analyze } from "../infrastructure/engine/engine.ts"
import { unknownReason } from "../../shared/moveIntent.ts"
import { explainMove } from "../domain/hints.ts"
import { lastMove, type Study } from "./game.ts"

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

// 実戦手が着手前の上位候補に入らなくても、着手後の読み筋をつなげられる。
export function reviewLine(study: Study, pv: string[]) {
  const last = lastMove(study)
  // 手番を反転して調べた仮想局面の読み筋は、実戦手に連結しない。
  if (!last || !pv.length || study.branch.sfen.split(" ")[1] === last.previous.split(" ")[1]) return
  const { previous, move } = last
  if (explainMove(previous, move).reason !== unknownReason) return
  return explainMove(previous, move, ...pv).reason
}

export async function analyzePosition(
  study: Study,
  scoreOnly: boolean,
): Promise<Evaluation | AnalysisResult | undefined> {
  const { game, ply, branch } = study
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
  if ("terminal" in data)
    return scoreOnly ? { terminal: data.terminal } : { ...data, trends: [] }

  const first = data.candidates[0]
  if (scoreOnly) return { score: first.score }
  return {
    ...data,
    reviewReason: reviewLine(study, first.pv),
    trends: trends(branch.position, data.candidates),
  }
}
