import type {
  AnalysisResult,
  Evaluation,
  Game,
  Comparison,
  PositionResult,
  Facts,
  Options,
  Search,
} from "../../shared/types/contracts.ts"

// Ignore retries for positions the user has already left.
export function createApi(currentVersion: () => number) {
  function api(kif: string): Promise<Game>
  function api(
    kif: string,
    ply: number,
    token: number,
    options: Options & { positionOnly: true },
  ): Promise<PositionResult>
  function api(
    kif: string,
    ply: number,
    token: number,
    options: Options & { compareLines: string[][] },
  ): Promise<Comparison>
  function api(
    kif: string,
    ply: number,
    token: number,
    options: Options & { outlookMoves: string[]; outlookLine: string[] },
  ): Promise<Facts>
  function api(
    kif: string,
    ply: number,
    token: number,
    options: Search & { scoreOnly: true },
  ): Promise<Evaluation>
  function api(
    kif: string,
    ply: number,
    token: number,
    options: Search & { scoreOnly?: false },
  ): Promise<AnalysisResult>
  async function api(
    kif: string,
    ply?: number,
    token?: number,
    options?: Options,
  ): Promise<unknown> {
    const body = JSON.stringify({ kif, ply, ...options })
    for (let retries = 10; ; retries--) {
      const res = await fetch("/api/kif", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      })
      if (res.status !== 429 || !retries || token !== currentVersion()) {
        const data = await res.json()
        if (!res.ok) throw Error(data.error)
        return data
      }
      await new Promise((resolve) => setTimeout(resolve, 300))
      if (token !== currentVersion())
        throw new DOMException("Position changed", "AbortError")
    }
  }
  return api
}
