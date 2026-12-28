import type { createApi } from "./api.ts"
import {
  analysisKey,
  type createStudyCache,
  type Analysis,
} from "../state/state.ts"

export function createAnalysisService(
  api: ReturnType<typeof createApi>,
  cache: ReturnType<typeof createStudyCache>,
  currentVersion: () => number,
  currentKif: () => string,
) {
  // The engine accepts one search at a time. Drop queued work after navigation.
  let engineReady = Promise.resolve()
  function searchPosition<T>(token: number, run: () => Promise<T>) {
    const request = engineReady.then(() => {
      if (token !== currentVersion())
        throw new DOMException("Position changed", "AbortError")
      return run()
    })
    engineReady = request.then(
      () => {},
      () => {},
    )
    return request
  }
  async function analysis(
    n: number,
    moves: string[],
    token: number,
    otherTurn = false,
  ): Promise<Analysis> {
    const key = analysisKey(n, moves, otherTurn)
    const cached = cache.candidates(key)
    if (cached) return cached
    const data = await searchPosition(token, () =>
      api(currentKif(), n, token, { variation: moves, otherTurn }),
    )
    if (token !== currentVersion())
      throw new DOMException("Position changed", "AbortError")
    cache.saveAnalysis(key, data)
    return data
  }

  function evaluate(n: number, moves: string[], token: number) {
    return searchPosition(token, () =>
      api(currentKif(), n, token, { variation: moves, scoreOnly: true }),
    )
  }
  return { analysis, evaluate }
}
