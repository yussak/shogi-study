import type {
  Options,
  Game,
  Facts,
  Comparison,
} from "../../shared/types/contracts.ts"
import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import { compareLines } from "../domain/compare.ts"
import { lineEvidence, outlookFacts } from "../domain/outlook.ts"
import { readGame, studyPosition } from "../domain/kif.ts"
import {
  analyzePosition,
  describePosition,
  runAnalysis,
} from "../services/study.ts"

export const api = new Hono()
api.use(
  "/*",
  bodyLimit({
    maxSize: 262144,
    onError: (c) => c.json({ error: "棋譜が長すぎます。" }, 413),
  }),
)
const waitMessage = { error: "解析中です。少し待って再度お試しください。" }
api.get("/analysis", async (c) => {
  c.header("Cache-Control", "no-store")
  const data = await runAnalysis()
  return data ? c.json(data) : c.json(waitMessage, 429)
})
api.post("/kif", async (c) => {
  c.header("Cache-Control", "no-store")
  const input = await c.req
    .json<Partial<Record<keyof Options | "kif", unknown>> & { ply?: number }>()
    .catch(() => null)
  if (typeof input?.kif !== "string")
    return c.json({ error: "KIF棋譜を貼り付けてください。" }, 400)
  let game: Game
  try {
    game = readGame(input.kif)
  } catch {
    return c.json(
      {
        error:
          "棋譜を読み込めません。盤面図と手順を含むKIF本譜を確認してください。",
      },
      400,
    )
  }
  const ply = input.ply
  if (ply === undefined) return c.json(game)
  if (!Number.isInteger(ply) || !game.frames[ply])
    return c.json({ error: "手数が範囲外です。" }, 400)
  let branch
  try {
    branch = studyPosition(
      game.frames[ply].sfen,
      input.variation === undefined ? [] : input.variation,
      ply,
      input.otherTurn === true,
    )
  } catch {
    return c.json(
      { error: "この手は指せません。検討手順を確認してください。" },
      400,
    )
  }
  if (input.compareLines !== undefined) {
    try {
      return c.json(
        compareLines(branch.position, input.compareLines) satisfies Comparison,
      )
    } catch {
      return c.json({ error: "比較する手順を再現できません。" }, 400)
    }
  }
  if (input.outlookMoves !== undefined) {
    const moves = input.outlookMoves
    if (
      !Array.isArray(moves) ||
      moves.length > 3 ||
      !moves.every((m) => typeof m === "string")
    )
      return c.json({ error: "候補手が正しくありません。" }, 400)
    const line = input.outlookLine
    if (
      !Array.isArray(line) ||
      !line.length ||
      line[0] !== moves[0] ||
      line.length > 16 ||
      !line.every((m) => typeof m === "string" && m.length <= 5)
    )
      return c.json({ error: "読み筋が正しくありません。" }, 400)
    let events
    try {
      events = lineEvidence(branch.position, line)
    } catch {
      return c.json({ error: "読み筋を再現できません。" }, 400)
    }
    return c.json({
      ...outlookFacts(branch.position, moves),
      events,
    } satisfies Facts)
  }
  if (input.positionOnly === true)
    return c.json(describePosition(game, ply, branch))
  const data = await analyzePosition(
    game,
    ply,
    branch,
    input.scoreOnly === true,
  )
  return data ? c.json(data) : c.json(waitMessage, 429)
})
