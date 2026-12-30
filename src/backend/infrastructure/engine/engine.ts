import type { Terminal } from "../../../shared/types/contracts.ts"
import { Position } from "tsshogi"
import { legalMoves } from "../../domain/kif.ts"
import { spawn } from "node:child_process"
import { createInterface } from "node:readline"
import { createRequire } from "node:module"
import { count, depth, sfen, summarize } from "./analysis.ts"

const script = createRequire(import.meta.url).resolve(
  "@mizarjp/yaneuraou.k-p/usi.k-p.js",
)

export async function analyze(
  start = sfen,
  moves: string[] = [],
  current = start,
  scoreOnly = false,
) {
  const position = Position.newBySFEN(current)!
  const limit = legalMoves(position, scoreOnly ? 1 : count).length
  if (limit === 0)
    return {
      sfen: current,
      candidates: [],
      terminal: position.checked ? "mate" : "noMoves",
    } satisfies { sfen: string; candidates: []; terminal: Terminal }
  const child = spawn(process.execPath, [script], {
    stdio: ["pipe", "pipe", "inherit"],
  })
  const output = createInterface({ input: child.stdout })
  const send = (command: string) => child.stdin.write(command + "\n")
  const timer = setTimeout(() => child.kill("SIGKILL"), 15000)
  const lines: string[] = []
  let failure: Error | undefined
  function fail(error: Error) {
    failure = error
    output.close()
  }
  child.on("error", fail)
  child.stdin.on("error", fail)
  try {
    send("usi")
    for await (const line of output) {
      if (line === "usiok") {
        send("setoption name Threads value 1")
        send("setoption name USI_Hash value 32")
        send("setoption name USI_OwnBook value false")
        send("setoption name MultiPV value " + limit)
        send("isready")
      } else if (line === "readyok") {
        send("usinewgame")
        send(
          "position sfen " +
            start +
            (moves.length ? " moves " + moves.join(" ") : ""),
        )
        send("go depth " + depth)
      } else if (line.startsWith("info depth ")) {
        lines.push(line)
      } else if (line.startsWith("bestmove ")) {
        const bestmove = line.split(" ")[1]
        if (!bestmove) throw new Error("Missing bestmove")
        return summarize(lines, bestmove, current, limit)
      }
    }
    throw (
      failure ??
      new Error(child.killed ? "Engine timeout" : "Engine exited early")
    )
  } finally {
    clearTimeout(timer)
    output.close()
    child.kill("SIGKILL")
  }
}
