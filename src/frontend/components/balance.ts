import type { Score } from "../../shared/types/contracts.ts"
import type { Balance } from "../state/state.ts"
import { displayScore, outlook, scoreText, terminalText } from "../services/feedback.ts"
import { $ } from "./dom.ts"

export function hideMateForecast(score?: Score) {
  return score?.type === "mate"
}
export function visibleScore(score: Score, nearTurn: boolean) {
  return hideMateForecast(score) ? "" : scoreText(displayScore(score, nearTurn))
}

function balanceView(result: Balance, nearTurn: boolean) {
  switch (result.terminal) {
    case "mate":
      return { label: nearTurn ? "詰まされました" : "詰み", width: nearTurn ? 0 : 100 }
    case "noMoves":
      return undefined
    case undefined:
      return outlook(displayScore(result.score ?? result.candidates[0].score, nearTurn))
    default:
      return result satisfies never
  }
}

export function renderBalance(latest: Balance | undefined, nearTurn: boolean) {
  const view = latest && balanceView(latest, nearTurn)
  const balance = $("balance")
  balance.classList.remove("failed")
  balance.classList.toggle("pending", !latest)
  balance.classList.toggle("no-moves", latest?.terminal === "noMoves")
  const active = !latest?.terminal
  $("nearRate").setAttribute("aria-current", String(active && nearTurn))
  $("farRate").setAttribute("aria-current", String(active && !nearTurn))
  if (!view) {
    $("outlook").textContent = latest ? terminalText.noMoves.short : ""
    $("opponentRate").textContent = ""
    balance.removeAttribute("aria-label")
    balance.removeAttribute("title")
    return
  }
  const score = latest?.score ?? latest?.candidates?.[0]?.score
  const near = view.width + "%"
  const far = 100 - view.width + "%"
  $("outlook").textContent = near
  $("opponentRate").textContent = far
  $("fill").style.width = near
  const label =
    "推定勝率 自分 " +
    near +
    "、相手 " +
    far +
    (hideMateForecast(score) ? "" : "（" + view.label + "）")
  balance.setAttribute("aria-label", label)
  balance.title = label
}
