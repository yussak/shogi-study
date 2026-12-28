import type {
  Game,
  PositionResult,
  Evaluation,
  AnalysisResult,
} from "../../shared/types/contracts.ts"
import { Position } from "tsshogi"
import { positionNotes, trends } from "../domain/positionNotes.ts"
import { hint } from "../domain/hints.ts"
import { studyMoves, type studyPosition } from "../domain/kif.ts"
import { analyze } from "../engine/engine.ts"

type Branch = ReturnType<typeof studyPosition>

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

export function describePosition(
  game: Game,
  ply: number,
  branch: Branch,
): PositionResult {
  const legal = studyMoves(branch.position)
  const move = branch.history.at(-1) || game.frames[ply].move
  const previous = branch.history.length
    ? branch.previous
    : game.frames[ply - 1]?.sfen
  return {
    sfen: branch.sfen,
    labels: branch.labels,
    lastReason: move && previous ? hint(previous, move) : null,
    legal,
    notes: positionNotes(
      branch.position,
      Position.newBySFEN(game.frames[0].sfen)!,
      ply + branch.history.length,
      legal.some((move) => !move.startsWith("!")),
    ),
  }
}

export async function analyzePosition(
  game: Game,
  ply: number,
  branch: Branch,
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
