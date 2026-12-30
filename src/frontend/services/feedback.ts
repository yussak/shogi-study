import type { Candidate, Score, Terminal } from "../../shared/types/contracts.ts"

export const terminalText = {
  mate: { short: "詰み", message: "詰みです。" },
  noMoves: { short: "合法手なし", message: "合法手がありません。" },
} satisfies Record<Terminal, { short: string; message: string }>

// Scores returned by USI belong to the side to move.
export function opposite({ type, value }: Score): Score {
  if (type === "cp") return { type, value: -value }
  return { type, value: value === "+" ? "-" : value === "-" ? "+" : -value }
}

export function signed(n: number) {
  return (n > 0 ? "+" : "") + n
}

function losing(score: Score) {
  return String(score.value).startsWith("-")
}

export function isMatedScore(score?: Score) {
  return score?.type === "mate" && losing(score)
}

export function scoreText(score: Score) {
  if (score.type === "cp") return signed(score.value)
  const distance =
    typeof score.value === "number" ? Math.abs(score.value) + "手で" : ""
  return distance + (losing(score) ? "詰まされる" : "詰み")
}

export function outlook(score: Score) {
  if (score.type === "mate")
    return { label: scoreText(score), width: losing(score) ? 0 : 100 }
  const n = score.value
  const magnitude = Math.abs(n)
  const label =
    magnitude <= 100
      ? "互角"
      : magnitude < 500
        ? n > 0
          ? "やや有利"
          : "やや不利"
        : magnitude < 1200
          ? n > 0
            ? "優勢"
            : "劣勢"
          : n > 0
            ? "大きく優勢"
            : "大きく劣勢"
  // Logistic estimate. Reserve 0% and 100% for mate.
  const lower = Math.max(1, Math.round(100 / (1 + Math.exp(magnitude / 600))))
  return { label, width: n < 0 ? lower : 100 - lower }
}

// Both scores must use the mover's perspective.
export function grade(best: Score, played: Score, first = false) {
  if (first) return "最善手"
  if (played.type === "mate" && !losing(played)) return "詰み筋"
  if (best.type === "mate" && losing(best)) return "相手に詰み筋"
  if (played.type === "mate") return "詰みを許す"
  if (best.type === "mate") return "詰みを逃した可能性"
  const loss = best.value - played.value
  if (loss <= 50) return "好手"
  if (loss <= 150) return "まずまず"
  if (loss <= 300) return "疑問手"
  if (loss <= 600) return "悪手"
  return "大悪手"
}

export function displayScore(
  score: Extract<Score, { type: "cp" }>,
  mine: boolean,
): Extract<Score, { type: "cp" }>
export function displayScore(score: Score, mine: boolean): Score
export function displayScore(score: Score, mine: boolean) {
  return mine ? score : opposite(score)
}

// Evaluate the move as played. Only the displayed numbers depend on board orientation.
export function assess<T extends Pick<Candidate, "move" | "depth" | "score">>(
  before: { candidates: T[] } | undefined,
  move: string,
  reply: Pick<Candidate, "depth" | "score"> | undefined,
  mine = true,
) {
  const best = before?.candidates[0]
  if (!reply) return { label: "詰み", change: "" }
  if (!best) return { label: "判定保留", change: "" }
  const after = opposite(reply.score)
  const comparable =
    best.depth === reply.depth &&
    best.score.type === "cp" &&
    after.type === "cp"
  const from = displayScore(best.score, mine)
  const to = displayScore(after, mine)
  const change =
    scoreText(from) +
    " → " +
    scoreText(to) +
    (comparable && to.type === "cp" && from.type === "cp"
      ? "（変化 " + signed(to.value - from.value) + "）"
      : "")
  // Prefer comparing moves from the same root search when available.
  const candidate = before?.candidates.find((c) => c.move === move)
  const label = candidate
    ? grade(best.score, candidate.score, best.move === move)
    : comparable || best.score.type === "mate" || after.type === "mate"
      ? grade(best.score, after)
      : "判定保留"
  return {
    label,
    change,
    alternative: best.move !== move && label !== "詰み筋" ? best : undefined,
  }
}

export function moveLabel(move: string, label: string) {
  return move.includes("*") && !label.endsWith("打") ? label + "打" : label
}
// The engine's hint templates use pronouns relative to the mover.
export function reasonFor(text: string, mine: boolean) {
  return mine
    ? text
    : text.replace(/自分|相手/g, (word) => (word === "自分" ? "相手" : "自分"))
}
