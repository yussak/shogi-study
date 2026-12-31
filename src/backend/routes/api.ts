import { configuredPositions } from "./positions.ts"
import type { Options } from "../../shared/types/contracts.ts"
import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import { analyzePosition, runAnalysis } from "../services/analysis.ts"
import { loadGame, describePosition } from "../services/game.ts"
import { compareVariations } from "../services/comparison.ts"
import { describeOutlook } from "../services/outlook.ts"

export const api = new Hono()
api.use(
  "/*",
  bodyLimit({
    maxSize: 262144,
    onError: (c) => c.json({ error: "棋譜が長すぎます。" }, 413),
  }),
)
api.route("/positions", configuredPositions())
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
  const outlook = input.outlookMoves !== undefined
  const modes = [
    input.positionOnly === true,
    input.scoreOnly === true,
    input.compareLines !== undefined,
    outlook,
  ].filter(Boolean).length
  if (
    modes > 1 ||
    outlook !== (input.outlookLine !== undefined) ||
    (modes > 0 && input.ply === undefined)
  )
    return c.json({ error: "解析の指定が正しくありません。" }, 400)
  const study = loadGame(
    input.kif,
    input.ply,
    input.variation,
    input.otherTurn === true,
  )
  if ("error" in study) return c.json(study, 400)
  if ("frames" in study) return c.json(study)
  if (input.compareLines !== undefined) {
    const comparison = compareVariations(study, input.compareLines)
    return comparison
      ? c.json(comparison)
      : c.json({ error: "比較する手順を再現できません。" }, 400)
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
    const facts = describeOutlook(study, moves, line)
    return facts
      ? c.json(facts)
      : c.json({ error: "読み筋を再現できません。" }, 400)
  }
  if (input.positionOnly === true) return c.json(describePosition(study))
  const data = await analyzePosition(study, input.scoreOnly === true)
  return data ? c.json(data) : c.json(waitMessage, 429)
})
