import type { Candidate } from "../../shared/types/contracts.ts"
import {
  displayScore,
  outlook,
  moveLabel,
  reasonFor,
} from "../services/feedback.ts"
import { $, span } from "./dom.ts"

export function renderCandidateScores(
  candidates: Candidate[] | undefined,
  mine: boolean,
) {
  if (!candidates) return
  $("list")
    .querySelectorAll(".choice")
    .forEach((card, index) => {
      const c = candidates[index]
      if (!c) return
      const points = card.querySelector<HTMLElement>(".pick b")!
      points.textContent =
        c.score.type === "cp"
          ? outlook(displayScore(c.score, mine)).width + "%"
          : ""
      points.hidden = !points.textContent
      const reason = card.querySelector(".reason")
      if (reason) reason.textContent = reasonFor(c.reason, mine)
    })
}

export function renderCandidates({
  candidates,
  legal,
  lineOnly,
  expandMove,
  play,
  onCompare,
}: {
  candidates: Candidate[]
  legal: string[]
  lineOnly: boolean
  expandMove?: string
  play: (move: string) => void
  onCompare: (candidate: Candidate) => void
}) {
  $("list").replaceChildren()
  for (const c of candidates) {
    const btn = document.createElement("button")
    btn.className = "pick"
    btn.dataset.move = c.move
    const row = document.createElement("div"),
      title = span(moveLabel(c.move, c.notation[0])),
      rank = document.createElement("em"),
      points = document.createElement("b")
    title.className = "move"
    rank.textContent = "0" + c.rank
    title.prepend(rank)
    row.append(title)
    if (!lineOnly && c.purpose === "王手") {
      const purpose = span(c.purpose)
      purpose.className = "purpose"
      row.append(purpose)
    }
    row.append(points)
    btn.append(row)
    const card = document.createElement("div"),
      head = document.createElement("div")
    card.className = "choice"
    head.className = "row"
    const action = document.createElement("button")
    action.className = "play primary"
    action.textContent = "指す"
    action.setAttribute("aria-label", c.notation[0] + "を指す")
    action.onclick = () => play(c.move)
    const detail = document.createElement("div")
    detail.className = "choice-detail"
    detail.id = "detail-" + c.rank
    const pv = document.createElement("div")
    pv.className = "pv"
    const label = document.createElement("b")
    label.textContent = "読み筋"
    pv.append(label, ...c.notation.map(span))
    if (!lineOnly) {
      const reason = span("")
      reason.className = "reason"
      detail.append(reason)
    }
    detail.append(pv)
    if (legal.some((m) => !m.startsWith("!") && m !== c.move)) {
      const compare = document.createElement("button")
      compare.className = "compareOpen"
      compare.textContent = "他の手と比較"
      compare.onclick = (event) => {
        event.stopPropagation()
        onCompare(c)
      }
      detail.append(compare)
    }
    btn.setAttribute("aria-controls", detail.id)
    function setExpanded(open: boolean) {
      detail.hidden = !open
      btn.setAttribute("aria-expanded", String(open))
    }
    setExpanded(lineOnly || c.move === expandMove)
    card.onclick = (event) => {
      if (event.target instanceof Node && !action.contains(event.target))
        setExpanded(Boolean(detail.hidden))
    }
    head.append(btn, action)
    card.append(head, detail)
    $("list").append(card)
  }
}
