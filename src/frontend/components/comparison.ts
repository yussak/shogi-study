import { requiredAt } from "../../shared/arrays.ts"
import { $, message } from "./dom.ts"
import type { Candidate, Comparison, AnalysisResult } from "../../shared/types/contracts.ts"
import { displayScore, scoreText } from "../services/feedback.ts"

type Choice = { title: string; reply?: Pick<Candidate, "depth" | "score"> }
type ComparisonOptions = {
  base: Candidate
  candidates: Candidate[]
  legal: string[]
  mine: boolean
  analyze: (move: string) => Promise<AnalysisResult>
  describe: (lines: string[][]) => Promise<Comparison>
  positionName: (square: string) => string
  names: Record<string, string>
  promote: (piece: string, done: (plus: string) => void) => void
}

function element(tag: string, text: string) {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}

// A child score belongs to the replying side. Compare choices for the
// mover, but keep the visible numbers in the viewer's perspective.
export function verdict(rows: Choice[], mine: boolean) {
  const scored: { title: string; depth: number; value: number }[] = []
  for (const { title, reply } of rows) {
    if (reply?.score.type !== "cp") return ""
    scored.push({ title, depth: reply.depth, value: reply.score.value })
  }
  const ranked = scored.sort((a, b) => a.value - b.value)
  const best = ranked[0]
  const worst = ranked.at(-1)
  if (!best || !worst) return ""
  if (!ranked.every((r) => r.depth === best.depth))
    return "探索の深さが異なるため、点差は比較できません。"
  const gap = worst.value - best.value
  if (gap <= 50) return "評価はほぼ同じです（最大差" + gap + "点）。"
  const close = ranked.filter((r) => r.value - best.value <= 50)
  return (
    (mine ? "自分" : "相手") +
    "の有力手　" +
    close.map((r) => r.title).join("・")
  )
}

function showResults(
  facts: Comparison,
  analyses: AnalysisResult[],
  mine: boolean,
) {
  const panel = $("compareResults")
  const rows = facts.rows.map((row, i) => {
    const { candidates, terminal } = requiredAt(analyses, i)
    return { ...row, reply: candidates[0], terminal }
  })
  const summary = verdict(rows, mine)
  panel.replaceChildren()
  if (summary) panel.append(element("b", summary))
  if (facts.common.length)
    panel.append(element("p", "共通点　" + facts.common.join("・") + "。"))
  for (const row of rows) {
    const card = element("section", "")
    const header = element("div", "")
    header.className = "row"
    const score = row.reply?.score
    const value =
      score?.type === "cp"
        ? scoreText(displayScore(score, !mine))
        : row.terminal === "mate"
          ? "詰み"
          : row.terminal
            ? "合法手なし"
            : score?.type === "mate"
              ? String(score.value).startsWith("-")
                ? "詰み筋あり"
                : "応手側に詰み筋"
              : ""
    header.append(element("b", row.title), element("b", value))
    card.append(header)
    if (row.note) card.append(element("p", row.note))
    if (row.line.length) {
      const line = element("div", "")
      line.className = "pv"
      line.append(
        element("b", "応手とその後の読み筋"),
        ...row.line.map((m) => element("span", m)),
      )
      card.append(line)
    }
    panel.append(card)
  }
  panel.append(
    element(
      "small",
      "各手の後から再解析した自分視点の評価です。候補一覧とは点数が変わることがあります。",
    ),
  )
}

export function openComparison({
  base,
  candidates,
  legal,
  mine,
  analyze,
  describe,
  positionName,
  names,
  promote,
}: ComparisonOptions) {
  const dialog = $("compareDialog")
  const board = $("compareBoard")
  const run = $("compareRun")
  const status = $("compareStatus")
  const options = $("compareOptions")
  const results = $("compareResults")
  const selected = new Set([base.move])
  const origin = (move: string) => move.slice(0, 2)
  const target = (move: string) => move.slice(2, 4)
  const moves = legal.filter((m) => !m.startsWith("!"))
  const clone = $("surface").cloneNode(true) as HTMLElement
  clone.querySelector("#far")!.classList.add("compareFar")
  for (const el of clone.querySelectorAll("[id]")) el.removeAttribute("id")
  board.replaceChildren(...clone.children)
  const buttons = Array.from(board.querySelectorAll("button"))
  let source = origin(base.move)
  function label(move: string) {
    const candidate = candidates.find((c) => c.move === move)
    if (candidate)
      return (
        candidate.notation[0] +
        (move.includes("*") && !candidate.notation[0].endsWith("打")
          ? "打"
          : "")
      )
    const from = buttons.find((b) => b.dataset.from === origin(move))
    const suffix = move.includes("*")
      ? "打"
      : move.endsWith("+")
        ? "成"
        : moves.includes(move + "+")
          ? "不成"
          : ""
    return (
      base.notation[0].slice(0, 1) +
      positionName(target(move)) +
      names[from!.dataset.piece!] +
      suffix
    )
  }
  function toggle(move: string) {
    if (selected.has(move)) selected.delete(move)
    else if (selected.size < 3) selected.add(move)
    else {
      status.textContent = "３手選択中です。選んだ手をタップすると外せます。"
      return
    }
    render()
  }
  function render() {
    status.textContent = ""
    const reference = [...selected][0]
    $("compareTitle").textContent = reference
      ? label(reference) + "と比較"
      : "手を選択"
    const targets = new Set(
      moves.filter((m) => m.startsWith(source)).map(target),
    )
    for (const b of buttons) {
      const sq = b.dataset.square
      b.classList.toggle("chosen", b.dataset.from === source)
      b.classList.toggle("valid", !!source && targets.has(sq ?? ""))
      b.classList.toggle("reference", !!reference && sq === target(reference))
      b.classList.toggle(
        "alternative",
        [...selected].some((m) => m !== reference && target(m) === sq),
      )
    }
    const items = new Set([...selected, ...candidates.map((c) => c.move)])
    $("compareChoices").replaceChildren(
      ...[...items].map((move) => {
        const on = selected.has(move)
        const b = element("button", label(move) + (on ? " ×" : ""))
        b.dataset.option = move
        b.classList.toggle("base", move === reference)
        b.setAttribute("aria-pressed", String(on))
        b.onclick = () => toggle(move)
        return b
      }),
    )
    run.disabled = selected.size < 2
    run.textContent =
      selected.size >= 2 ? selected.size + "手を比較する" : "比較する"
  }
  for (const b of buttons) {
    b.onclick = () => {
      const { from, square } = b.dataset
      const possible =
        source && square
          ? legal.filter((m) => m.startsWith(source + square))
          : []
      if (possible.length === 2) {
        const piece = buttons.find((b) => b.dataset.from === source)!.dataset
          .piece
        promote(piece!, (plus) => {
          const chosen = source + square + plus
          toggle(chosen)
        })
      } else if (possible.length === 1 && possible[0]) {
        toggle(possible[0])
      } else {
        source =
          from && source !== from && moves.some((m) => m.startsWith(from))
            ? from
            : ""
        render()
      }
    }
  }
  function pick() {
    options.hidden = false
    results.hidden = $("compareAgain").hidden = true
    options.inert = false
    render()
    dialog.scrollTop = 0
  }
  $("compareAgain").onclick = pick
  $("compareClose").onclick = () => dialog.close()
  dialog.onclose = () => {
    board.replaceChildren()
    results.replaceChildren()
    $("compareChoices").replaceChildren()
    run.onclick = $("compareAgain").onclick = null
  }
  run.onclick = async () => {
    const active = () => dialog.open && board.contains(buttons[0] ?? null)
    const choices = [...selected]
    options.inert = true
    run.disabled = true
    try {
      const data: AnalysisResult[] = []
      for (const move of choices) {
        run.textContent =
          "解析中… " + (data.length + 1) + " / " + choices.length
        const child = await analyze(move)
        if (!active() || !child) return
        data.push(child)
      }
      const lines = choices.map((m, i) => [
        m,
        ...(requiredAt(data, i).candidates[0]?.pv ?? []).slice(0, 15),
      ])
      const facts = await describe(lines)
      if (!active()) return
      showResults(facts, data, mine)
      options.hidden = true
      results.hidden = $("compareAgain").hidden = false
      dialog.scrollTop = 0
      $("compareAgain").focus({ preventScroll: true })
    } catch (error) {
      if (!active()) return
      pick()
      status.textContent = message(error) + " もう一度お試しください。"
    }
  }
  pick()
  dialog.showModal()
}
