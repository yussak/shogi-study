// One automatic checkpoint, independent of the user's named positions.
const key = "shogi-study:session:v1"

export type StudySession = {
  kif: string
  ply: number
  side: "b" | "w"
  moves: string[]
  depth: number
  example: string | null
}

export function readSession(): StudySession | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null")
    if (
      value &&
      typeof value.kif === "string" && value.kif.trim() &&
      Number.isSafeInteger(value.ply) && value.ply >= 0 &&
      (value.side === "b" || value.side === "w") &&
      Array.isArray(value.moves) && value.moves.length <= 256 &&
      value.moves.every((move: unknown) => typeof move === "string" && move.length <= 6) &&
      Number.isInteger(value.depth) && value.depth >= 0 &&
      value.depth <= value.moves.length &&
      (value.example === null || typeof value.example === "string")
    ) return value
  } catch {
    // Storage may be blocked, or a previous entry may be unreadable.
  }
}

export function saveSession(session: StudySession) {
  try {
    localStorage.setItem(key, JSON.stringify(session))
    return true
  } catch {
    return false
  }
}
