// Scores returned by USI belong to the side to move.
export function opposite({ type, value }) {
  return { type, value: value === "+" ? "-" : value === "-" ? "+" : -value }
}

export function signed(n) {
  return (n > 0 ? "+" : "") + n
}

function losing(score) {
  return String(score.value).startsWith("-")
}

export function scoreText(score) {
  if (score.type === "cp") return signed(score.value)
  const distance =
    typeof score.value === "number" ? Math.abs(score.value) + "手で" : ""
  return distance + (losing(score) ? "詰まされる" : "詰み")
}

export function outlook(score) {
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
  // Bounded visual scale only. This is not a win probability.
  return {
    label: label + "（" + signed(n) + "）",
    width: 50 + (46 * n) / (Math.abs(n) + 500),
  }
}

// Both scores must use the mover's perspective.
export function grade(best, played, first = false) {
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

export function assess(before, move, reply) {
  const best = before?.candidates[0]
  if (!reply) return { label: "詰み", change: "" }
  if (!best) return { label: "判定保留", change: "" }
  const after = opposite(reply.score)
  const comparable =
    best.depth === reply.depth &&
    best.score.type === "cp" &&
    after.type === "cp"
  const change = comparable
    ? signed(best.score.value) +
      " → " +
      signed(after.value) +
      "（変化 " +
      signed(after.value - best.score.value) +
      "）"
    : scoreText(best.score) + " → " + scoreText(after)
  // Prefer comparing moves from the same root search when available.
  const candidate = before.candidates.find((c) => c.move === move)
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
