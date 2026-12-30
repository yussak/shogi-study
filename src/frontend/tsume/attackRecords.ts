export type Depth = 1 | 3 | 5
export type Mode = Depth | "mix"
export type Attempt = {
  depth: Depth
  index: number
  result: "正解" | "不正解" | "スキップ" | "時間切れ"
  ms: number
}
export type Run = { mode: Mode; date: number; attempts: Attempt[] }

const prefix = "shogi-study:attack:v1:"
const outcomes = ["正解", "不正解", "スキップ", "時間切れ"]

function valid(run: Run) {
  return (
    run &&
    [1, 3, 5, "mix"].includes(run.mode) &&
    Number.isFinite(run.date) &&
    Array.isArray(run.attempts) &&
    run.attempts.every(
      (a) =>
        a &&
        [1, 3, 5].includes(a.depth) &&
        Number.isInteger(a.index) &&
        a.index >= 0 &&
        outcomes.includes(a.result) &&
        Number.isFinite(a.ms) &&
        a.ms >= 0,
    )
  )
}

export function loadRuns(): Run[] {
  const runs: Run[] = []
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue
      try {
        const run = JSON.parse(localStorage.getItem(key)!)
        if (valid(run)) runs.push(run)
      } catch {
        /* 壊れた記録だけを除外 */
      }
    }
  } catch {
    /* 保存不可でもプレイできる */
  }
  return runs.sort((a, b) => b.date - a.date)
}

export function saveRun(run: Run) {
  try {
    localStorage.setItem(prefix + run.date, JSON.stringify(run))
    return true
  } catch {
    return false
  }
}

export function stats({ attempts }: Run) {
  const correct = attempts.filter((a) => a.result === "正解")
  const answered = attempts.filter(
    (a) => a.result === "正解" || a.result === "不正解",
  )
  return {
    score: correct.length,
    accuracy: answered.length
      ? Math.round((correct.length * 100) / answered.length) + "%"
      : "—",
    average: correct.length
      ? (correct.reduce((n, a) => n + a.ms, 0) / correct.length / 1000).toFixed(
          1,
        ) + "秒"
      : "—",
  }
}
