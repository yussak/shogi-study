import type {
  Options,
  PositionResult,
  Evaluation,
  AnalysisResult,
} from "./contracts.ts"
import { compareLines } from "./compare.ts"
import { lineEvidence, outlookFacts } from "./outlook.ts"
import { Position } from "tsshogi"
import { positionNotes, trends } from "./positionNotes.ts"
import { hint } from "./hints.ts"
import { bodyLimit } from "hono/body-limit"
import { readGame, studyMoves, studyPosition } from "./kif.ts"
import { serveStatic } from "@hono/node-server/serve-static"
import { fileURLToPath } from "node:url"
import { Hono } from "hono"
import { analyze } from "./engine.ts"

export const app = new Hono()
const assets = serveStatic({
  root: fileURLToPath(new URL("../dist/", import.meta.url)),
})
app.get("/", assets)
app.get("/assets/*", assets)

app.use(
  "/api/*",
  bodyLimit({
    maxSize: 262144,
    onError: (c) => c.json({ error: "棋譜が長すぎます。" }, 413),
  }),
)
let busy = false
function run(
  start?: string,
  moves?: string[],
  current?: string,
  scoreOnly = false,
) {
  busy = true
  return analyze(start, moves, current, scoreOnly).finally(() => {
    busy = false
  })
}
const waitMessage = { error: "解析中です。少し待って再度お試しください。" }
app.get("/api/analysis", async (c) => {
  c.header("Cache-Control", "no-store")
  if (busy) return c.json(waitMessage, 429)
  return c.json(await run())
})
app.post("/api/kif", async (c) => {
  c.header("Cache-Control", "no-store")
  const input = await c.req
    .json<Partial<Record<keyof Options | "kif", unknown>> & { ply?: number }>()
    .catch(() => null)
  if (typeof input?.kif !== "string")
    return c.json({ error: "KIF棋譜を貼り付けてください。" }, 400)
  let game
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
      return c.json(compareLines(branch.position, input.compareLines))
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
    return c.json({ ...outlookFacts(branch.position, moves), events })
  }
  if (input.positionOnly === true) {
    const legal = studyMoves(branch.position)
    const move = branch.history.at(-1) || game.frames[ply].move
    const previous = branch.history.length
      ? branch.previous
      : game.frames[ply - 1]?.sfen
    return c.json({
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
    } satisfies PositionResult)
  }
  if (busy) return c.json(waitMessage, 429)
  const scoreOnly = input.scoreOnly === true
  const data = branch.engineStart
    ? await run(branch.engineStart, branch.engineMoves, branch.sfen, scoreOnly)
    : await run(
        game.frames[0].sfen,
        game.frames
          .slice(1, ply + 1)
          .map((f) => f.move)
          .concat(branch.history),
        branch.sfen,
        scoreOnly,
      )
  if (scoreOnly)
    return c.json({
      score: data.candidates[0]?.score,
      terminal: "terminal" in data ? data.terminal : undefined,
    } satisfies Evaluation)
  return c.json({
    ...data,
    trends: trends(branch.position, data.candidates),
  } satisfies AnalysisResult)
})
app.onError((error, c) => {
  console.error(error)
  return c.json({ error: "局面の解析に失敗しました" }, 503)
})
