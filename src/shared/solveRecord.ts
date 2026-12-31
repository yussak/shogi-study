export type SolveRecord = Readonly<{
  userId: string
  puzzleId: string
  solvedAt: number // Unix time in milliseconds
  elapsedMs: number
  usedHint: boolean
}>

type Outcome =
  | { kind: "incorrect" | "revealed" | "interrupted" }
  | { kind: "correct"; record: SolveRecord }

export function solveRecord(outcome: Outcome): SolveRecord | undefined {
  if (outcome.kind !== "correct") return
  const { elapsedMs, solvedAt } = outcome.record
  if (!Number.isSafeInteger(elapsedMs) || elapsedMs < 0)
    throw RangeError("Invalid elapsed time")
  if (!Number.isSafeInteger(solvedAt) || solvedAt < 0)
    throw RangeError("Invalid solve time")
  return outcome.record
}

export function solveSummary(
  records: readonly SolveRecord[],
  userId: string,
  puzzleId: string,
) {
  let count = 0
  let best: SolveRecord | undefined
  for (const record of records) {
    if (record.userId !== userId || record.puzzleId !== puzzleId) continue
    count++
    if (!best || record.elapsedMs < best.elapsedMs) best = record
  }
  return { status: count ? "正解済み" : "未正解", count, best }
}
