import type { Score } from "../../shared/types/contracts.ts"
import type { Balance } from "../state/state.ts"
import { displayScore, outlook, scoreText } from "../services/feedback.ts"
import { $ } from "./dom.ts"

export function hideMateForecast(score?: Score) {
  return score?.type === "mate"
}
export function visibleScore(score: Score, nearTurn: boolean) {
  return hideMateForecast(score) ? "" : scoreText(displayScore(score, nearTurn))
}
export function renderBalance(latest: Balance | undefined, nearTurn: boolean) {
  const score = latest?.score ?? latest?.candidates?.[0]?.score
  const mate = latest?.terminal === "mate"
  const show = mate || score
  $("balance").classList.remove("failed")
  $("balance").classList.toggle("pending", !show)
  if (!show) {
    $("outlook").textContent = $("opponentRate").textContent = ""
    $("balance").removeAttribute("aria-label")
    $("balance").removeAttribute("title")
    $("nearRate").setAttribute("aria-current", String(nearTurn))
    $("farRate").setAttribute("aria-current", String(!nearTurn))
    return
  }
  const view = mate
    ? {
        label: nearTurn ? "詰まされました" : "詰み",
        width: nearTurn ? 0 : 100,
      }
    : outlook(displayScore(score!, nearTurn))
  const near = view.width + "%"
  const far = 100 - view.width + "%"
  $("outlook").textContent = near
  $("opponentRate").textContent = far
  $("fill").style.width = near
  $("nearRate").setAttribute("aria-current", String(!mate && nearTurn))
  $("farRate").setAttribute("aria-current", String(!mate && !nearTurn))
  const label =
    "推定勝率 自分 " +
    near +
    "、相手 " +
    far +
    (hideMateForecast(score) ? "" : "（" + view.label + "）")
  $("balance").setAttribute("aria-label", label)
  $("balance").title = label
}
