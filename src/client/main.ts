import { showEvidence } from "./evidence.ts"
import { drawBoard, makeCell, positionName, names, promote } from "./board.ts"
import { $, message, span } from "./dom.ts"
import { createApi } from "./api.ts"
import type { Candidate, Game, Score, PositionResult } from "../contracts.ts"
import type {
  Analysis,
  Balance,
  Review,
  Session,
  Mode,
  Evidence,
} from "./state.ts"

import { openComparison } from "./comparison.ts"
import { setupEditor } from "./editor.ts"
import {
  moveLabel,
  reasonFor,
  assess,
  displayScore,
  isMatedScore,
  outlook,
  scoreText,
} from "./feedback.ts"

const example =
  "手合割：平手\n手数----指手---------消費時間--\n1 ７六歩(77)\n2 ８四歩(83)\n3 ２六歩(27)\n4 中断"
const endgame = `後手の持駒：銀　
  ９ ８ ７ ６ ５ ４ ３ ２ １
+---------------------------+
| ・ ・ ・ ・ ・ ・v金 ・v玉|一
| ・ ・ ・ ・ ・ ・ ・v歩 ・|二
| ・ ・ ・ ・ ・ ・ 銀 ・v歩|三
| ・ ・ ・ ・ ・ ・ ・ ・ ・|四
| ・ ・ ・ ・ 馬 ・ ・ ・ ・|五
| ・ ・ ・ ・ ・ ・ ・ ・ ・|六
|v歩v歩 ・ ・ ・ ・ ・ ・ ・|七
| ・ 金 ・ ・ ・ ・ ・v龍 ・|八
| 玉 ・ ・ ・ ・ ・ ・ ・ ・|九
+---------------------------+
先手の持駒：金　
先手番
手数----指手---------消費時間--`
let frames: Game["frames"] = [],
  ply = 0,
  kif = "",
  reverse = false,
  version = 0
let variation: string[] = [],
  legal: string[] = [],
  source = "",
  current = ""
function renderBranch(n: number, moves: string[], labels: string[]) {
  const dojo = mode === "dojo"
  const takeback = current.split(" ")[1] === "w" ? 1 : 2
  $("matta").hidden = !dojo
  $("matta").disabled = !dojo || moves.length < takeback
  $("matta").onclick = () => go(n, moves.slice(0, -takeback))
  $("undo").disabled = $("reset").disabled = !moves.length
  $("branch").hidden = !dojo && !moves.length
  $("history").hidden = dojo
  if (!moves.length) {
    $("branchTitle").textContent = n
      ? "検討開始局面（" + n + "手目）"
      : "開始局面"
    return
  }
  if (dojo) {
    const last = moveLabel(moves.at(-1)!, labels.at(-1)!)
      .replace(/^☗/, "▲")
      .replace(/^☖/, "△")
    $("branchTitle").textContent = n + moves.length + " " + last
    return
  }
  const start = n ? n + "手目" : "開始局面"
  $("branchTitle").textContent =
    "検討中　" + start + "から " + moves.length + "手"
  $("history").textContent = labels.join("　")
  $("history").scrollTop = $("history").scrollHeight
}
function play(move: string) {
  if (!legal.includes(move)) return
  if ($("surface").getBoundingClientRect().top < 0)
    $("surface").scrollIntoView({ block: "start" })
  go(ply, [...variation, move], { afterMove: true })
}
$("undo").onclick = () => go(ply, variation.slice(0, -1))
$("reset").onclick = () => go(ply)
function draw() {
  drawBoard(
    current,
    reverse,
    variation.at(-1) || frames[ply].move,
    source,
    legal,
    (from) => {
      source = from
    },
    play,
  )
}
const api = createApi(() => version)
function myTurn() {
  return (current.split(" ")[1] === "w") === reverse
}

let latest: Balance | undefined,
  reviewState: Review | undefined,
  balanceTimer: number | undefined
function hideMateForecast(score?: Score) {
  return mode === "dojo" && score?.type === "mate"
}
function visibleScore(score: Score) {
  return hideMateForecast(score) ? "" : scoreText(displayScore(score, myTurn()))
}
function renderBalance() {
  const score = latest?.score ?? latest?.candidates?.[0]?.score
  const mate = latest?.terminal === "mate"
  const show = mate || score
  $("balance").classList.remove("failed")
  $("balance").classList.toggle("pending", !show)
  if (!show) {
    $("outlook").textContent = $("opponentRate").textContent = ""
    $("balance").removeAttribute("aria-label")
    $("balance").removeAttribute("title")
    $("nearRate").setAttribute("aria-current", String(myTurn()))
    $("farRate").setAttribute("aria-current", String(!myTurn()))
    return
  }
  const nearTurn = myTurn()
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

function renderCandidateScores() {
  const candidates = latest?.candidates
  if (!candidates) return
  $("list")
    .querySelectorAll(".choice")
    .forEach((card, index) => {
      const c = candidates[index]
      const points = card.querySelector<HTMLElement>(".pick b")!
      points.textContent =
        c.score.type === "cp"
          ? outlook(displayScore(c.score, myTurn())).width + "%"
          : visibleScore(c.score)
      points.hidden = !points.textContent
      const reason = card.querySelector(".reason")
      if (reason) reason.textContent = reasonFor(c.reason, myTurn())
    })
}

const whyButton = $("whyButton")
const whyPanel = $("whyPanel")

async function investigate(
  n: number,
  moves: string[],
  token: number,
  root: Analysis,
) {
  const facts: Evidence = await api(kif, n, token, {
    variation: moves,
    outlookMoves: root.candidates.map((c) => c.move),
    outlookLine: root.candidates[0].pv.slice(0, 16),
  })
  if (token !== version) return
  if (!facts.checked) {
    const threat = await analysis(n, moves, token, true)
    if (token !== version) return
    facts.threat = threat.candidates[0]
  }
  for (const plan of facts.plans) {
    const after = await analysis(n, [...moves, plan.move], token)
    if (token !== version) return
    plan.reply = after.candidates[0]
    plan.terminal = after.terminal
  }
  return facts
}

function setupEvidence(
  n: number,
  moves: string[],
  token: number,
  fullAnalysis: () => Promise<Analysis>,
) {
  if (mode !== "dojo") return
  whyButton.hidden = false
  whyButton.disabled = true
  let pending: Promise<Evidence | undefined> | Evidence | undefined
  whyButton.onclick = async () => {
    const opening = whyPanel.hidden
    whyPanel.hidden = !opening
    whyButton.setAttribute("aria-expanded", String(opening))
    whyButton.textContent = opening ? "形勢の理由を閉じる" : "形勢の理由を見る"
    if (!opening) return
    whyPanel.textContent = "相手の狙いと応手を解析中…"
    try {
      const root = await fullAnalysis()
      if (token !== version || whyButton.disabled) return
      pending ??= root.evidence || investigate(n, moves, token, root)
      const result = await pending
      if (token !== version) return
      if (!result) return
      root.evidence = result
      if (!whyPanel.hidden)
        showEvidence(result, root.candidates[0], myTurn(), reverse)
    } catch {
      pending = undefined
      if (token !== version || whyPanel.hidden) return
      whyPanel.textContent = "追加解析に失敗しました。"
      const retry = document.createElement("button")
      retry.textContent = "再試行"
      retry.onclick = () => {
        whyPanel.hidden = true
        whyButton.click()
      }
      whyPanel.append(retry)
    }
  }
}

function badge(label: string) {
  const tag = document.createElement("em")
  tag.className = "rating"
  tag.classList.toggle("warn", /悪手|疑問|許す|逃した/.test(label))
  tag.textContent = label
  return tag
}

// A path includes the main-line index and all moves in this variation.
let analyses: Session["analyses"] = new Map()
function analysisKey(n: number, moves: string[], otherTurn = false) {
  return [n, ...moves, otherTurn].join("/")
}
// The engine accepts one search at a time. Drop queued work after navigation.
let engineReady = Promise.resolve()
function searchPosition<T>(token: number, run: () => Promise<T>) {
  const request = engineReady.then(() => {
    if (token !== version)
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
  const cached = analyses.get(key)
  if (cached?.candidates) return cached
  const data = await searchPosition(token, () =>
    api(kif, n, token, { variation: moves, otherTurn }),
  )
  if (token !== version)
    throw new DOMException("Position changed", "AbortError")
  analyses.delete("score/" + key)
  analyses.set(key, data)
  if (analyses.size > 100) analyses.delete(analyses.keys().next().value!)
  return data
}
// Compare replies at the same depth. Their scores belong to the opponent.
let trials: Session["trials"] = new Map()
async function reviewMove(
  n: number,
  moves: string[],
  position: PositionResult,
  data: Analysis,
  token: number,
) {
  const reply = data.candidates[0]
  if (!position.lastReason || (!reply && data.terminal !== "mate")) return
  const step = moves.at(-1) || frames[n].move
  const otherTurn = step.startsWith("!")
  const move = step.replace(/^!/, "")
  const parent = { ply: moves.length ? n : n - 1, moves: moves.slice(0, -1) }
  const key = analysisKey(parent.ply, parent.moves, otherTurn)
  let before
  try {
    before = await analysis(parent.ply, parent.moves, token, otherTurn)
  } catch {
    // Keep the current analysis usable if the previous position failed.
  }
  if (token !== version) return
  const entry = {
    move,
    label: position.labels.at(-1) || frames[n].label,
    reason: position.lastReason,
    before,
    reply,
    trial: !!moves.length,
    otherTurn,
  }
  const other = trials.get(key)?.find((item) => item.move !== move)
  const pair = other ? [entry, other] : [entry]
  trials.set(key, pair)
  if (trials.size > 256) trials.delete(trials.keys().next().value!)

  reviewState = { pair, parent }
  $("review").open = entry.trial
  renderReview()
}

function renderReview() {
  if (!reviewState) return
  const { pair, parent } = reviewState
  const mine = !myTurn()
  const [entry, other] = pair
  const panel = $("review")
  const title = document.createElement("summary")
  panel.replaceChildren(title)
  let alternative: Candidate | undefined
  for (const item of pair) {
    const report = assess(item.before, item.move, item.reply, mine)
    if (item === entry) alternative = report.alternative
    const points = item.reply
      ? visibleScore(item.reply.score)
      : mine
        ? "詰み"
        : "詰まされました"
    const row = document.createElement("div")
    const heading = document.createElement("b")
    if (item === entry) {
      title.append(
        mine ? "自分の手　" : "相手の手　",
        item.label + "　",
        badge(report.label),
      )
      heading.textContent = (item.trial ? "検討手" : "本譜") + "　" + points
    } else {
      heading.textContent = "比較手　" + item.label + "　" + points
      row.append(badge(report.label))
    }
    row.append(heading)
    if (
      report.change &&
      !hideMateForecast(item.before?.candidates[0]?.score) &&
      !hideMateForecast(item.reply?.score)
    )
      row.append(span("着手前後　" + report.change))
    row.append(span(reasonFor(item.reason, mine)))
    if (item.reply) {
      const response = document.createElement("small")
      response.textContent =
        (mine ? "相手" : "自分") + "の応手例　" + item.reply.notation[0]
      row.append(response)
    }
    panel.append(row)
  }
  if (alternative && entry.otherTurn) {
    // Undo restores the original turn, whose candidates belong to the other player.
    panel.append(span("第1候補　" + alternative.notation[0]))
  } else if (alternative) {
    const button = document.createElement("button")
    button.textContent =
      "一手戻って検討（第1候補 " + alternative.notation[0] + "）"
    button.onclick = () =>
      go(parent.ply, parent.moves, { expandMove: alternative?.move })
    panel.append(button)
  }
  if (
    other &&
    entry.reply?.score.type === "cp" &&
    other.reply?.score.type === "cp" &&
    entry.reply.depth === other.reply.depth
  ) {
    const delta =
      displayScore(entry.reply.score, myTurn()).value -
      displayScore(other.reply.score, myTurn()).value
    const higher = delta > 0 ? entry : other
    const note = document.createElement("small")
    note.textContent = delta
      ? higher.label + "の方が自分にとって " + Math.abs(delta) + " 点有利です。"
      : "同じ評価です。"
    panel.append(note)
  }
  panel.hidden = false
}
const compact = matchMedia("(max-width: 760px)")
function placeNotes() {
  if (compact.matches) $("list").after($("notes"))
  else document.querySelector(".overview")!.before($("notes"))
}
compact.addEventListener("change", placeNotes)
placeNotes()
function renderNotes(notes: PositionResult["notes"]) {
  $("phase").textContent = notes.mover + "番 ・ " + notes.phase + "（目安）"
  $("point").textContent = notes.point
  $("question").textContent = notes.question
  $("question").hidden = !notes.question
  $("material").textContent = notes.material
  const kings = notes.kings.map(
    (k) =>
      k.side +
      "玉の隣に金銀" +
      k.guards +
      "枚。相手の利きは周囲" +
      k.pressure +
      "マス。",
  )
  $("shelter").hidden = !kings.length
  $("shelter").textContent = kings.join("\n")
  $("trends").textContent = ""
  $("trends").hidden = true
  $("notes").hidden = false
}

const reply = $("aiReply")
function setReplyPending(pending: boolean) {
  reply.disabled = pending
  reply.hidden = pending
  $("turn").textContent = pending ? "AI思考中…" : "相手の番"
  const analyze = document.querySelector<HTMLButtonElement>("#analyze")
  if (analyze) analyze.disabled = pending
  $("list").inert = pending && !analyze
  $("surface").inert = pending
}
async function requestReply(n: number, moves: string[], token: number) {
  if (token !== version || reply.disabled) return
  $("replyError").textContent = ""
  clearTimeout(balanceTimer)
  setReplyPending(true)
  try {
    const data = await analysis(n, moves, token)
    if (token !== version) return
    const move = data.candidates[0]?.move
    if (!move || move.startsWith("!") || !legal.includes(move)) {
      analyses.delete(analysisKey(n, moves))
      throw Error("合法な応手が見つかりませんでした。")
    }
    play(move)
  } catch (e) {
    if (token !== version) return
    setReplyPending(false)
    $("replyError").textContent = message(e) + " もう一度お試しください。"
  }
}
async function go(
  n: number,
  moves: string[] = [],
  {
    expandMove,
    afterMove = false,
  }: { expandMove?: string; afterMove?: boolean } = {},
) {
  clearTimeout(balanceTimer)
  const token = ++version
  source = ""
  legal = []
  reviewState = undefined
  latest = undefined
  whyButton.hidden = whyPanel.hidden = true
  whyButton.setAttribute("aria-expanded", "false")
  whyButton.textContent = "形勢の理由を見る"
  whyPanel.replaceChildren()
  renderBalance()
  $("review").hidden = true
  $("notes").hidden = true
  reply.hidden = true
  $("replyError").textContent = ""
  $("list").inert = false
  const previousButton = document.querySelector<HTMLButtonElement>("#analyze")
  if (mode === "dojo" && afterMove && previousButton)
    previousButton.disabled = true
  else $("list").textContent = "読み込み中…"
  $("surface").inert = true
  $("record").inert = true
  try {
    const position = await api(kif, n, token, {
      variation: moves,
      positionOnly: true,
    })
    if (token !== version) return
    if (mode === "game") renderNotes(position.notes)
    current = position.sfen
    renderBalance()
    legal = position.legal
    variation = moves
    ply = n
    $("surface").inert = false
    $("record").inert = moves.length > 0
    $("record").hidden =
      mode === "dojo" ? frames.length === 1 : moves.length > 0
    $("record").style.visibility =
      mode === "dojo" && moves.length ? "hidden" : ""
    renderBranch(n, moves, position.labels)
    $("ply").value = String(n)
    $("prev").disabled = $("first").disabled = n === 0
    $("next").disabled = $("last").disabled = n === frames.length - 1
    draw()
    if (moves.length >= 256) {
      legal = []
      $("list").textContent =
        "検討は256手までです。一手戻るか、開始局面に戻ってください。"
      return
    }
    const button = document.createElement("button")
    if (
      mode === "dojo" &&
      current.split(" ")[1] === "w" &&
      legal.some((move) => !move.startsWith("!"))
    ) {
      setReplyPending(false)
      reply.onclick = () => requestReply(n, moves, token)
    }
    button.id = "analyze"
    button.className = "primary"
    button.textContent = "候補手を見る"
    // A quick score must never replace a full search or populate the move list.
    let full: Promise<Analysis> | undefined
    function updateBalance(data: Balance) {
      latest = data
      renderBalance()
      const score = data.score ?? data.candidates?.[0]?.score
      whyButton.disabled = score?.type !== "cp"
      if (whyButton.disabled) whyPanel.hidden = true
    }
    function fullAnalysis() {
      clearTimeout(balanceTimer)
      full ??= analysis(n, moves, token)
        .then((data) => {
          if (token === version) updateBalance(data)
          return data
        })
        .catch((error) => {
          full = undefined
          throw error
        })
      return full
    }
    setupEvidence(n, moves, token, fullAnalysis)
    const key = analysisKey(n, moves)
    const scoreKey = "score/" + key
    const cached = analyses.get(key) ?? analyses.get(scoreKey)
    if (cached) updateBalance(cached)
    else if (!(afterMove && !reply.hidden)) {
      balanceTimer = setTimeout(async () => {
        try {
          const result = await searchPosition(token, () =>
            api(kif, n, token, { variation: moves, scoreOnly: true }),
          )
          if (token !== version || full) return
          analyses.set(scoreKey, result)
          if (analyses.size > 100)
            analyses.delete(analyses.keys().next().value!)
          updateBalance(result)
        } catch {
          if (token === version && !full) {
            $("balance").classList.remove("pending")
            $("outlook").textContent = "取得失敗"
            $("balance").classList.add("failed")
          }
        }
      }, 300)
    }
    button.onclick = () =>
      showCandidates(n, moves, position, token, expandMove, fullAnalysis)
    $("list").replaceChildren(button)
    if (afterMove && !reply.hidden) void requestReply(n, moves, token)
  } catch (e) {
    if (token !== version) return
    $("record").inert = false
    const retry = document.createElement("button")
    retry.textContent = "再読み込み"
    retry.onclick = () => go(n, moves, { expandMove, afterMove })
    $("list").replaceChildren(message(e) + " ", retry)
  }
}
async function showCandidates(
  n: number,
  moves: string[],
  position: PositionResult,
  token: number,
  expandMove: string | undefined,
  fullAnalysis: () => Promise<Analysis>,
) {
  reply.disabled = true
  $("replyError").textContent = ""
  $("list").textContent = "解析中…"
  try {
    const data = await fullAnalysis()
    if (token !== version) return
    if (mode === "game") {
      $("trends").textContent = data.trends.join(" ")
      $("trends").hidden = !data.trends.length
    }
    const lineOnly = mode === "dojo" && isMatedScore(data.candidates[0]?.score)
    if (!lineOnly) void reviewMove(n, moves, position, data, token)
    if (data.terminal) {
      $("list").textContent =
        data.terminal === "mate" ? "詰みです。" : "合法手がありません。"
      return
    }
    $("list").replaceChildren()
    for (const c of data.candidates) {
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
          openComparison({
            base: c,
            candidates: data.candidates,
            legal,
            mine: myTurn(),
            positionName,
            names,
            promote,
            analyze: (move) => analysis(n, [...moves, move], token),
            describe: (compareLines) =>
              api(kif, n, token, { variation: moves, compareLines }),
          })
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
    renderCandidateScores()
  } catch (e) {
    if (token === version) {
      const retry = document.createElement("button")
      retry.textContent = "候補手を見る"
      retry.onclick = () =>
        showCandidates(n, moves, position, token, expandMove, fullAnalysis)
      $("list").replaceChildren(message(e) + " ", retry)
    }
  } finally {
    if (token === version) reply.disabled = false
  }
}
let mode: Mode = "game"
const sessions = new Map<Mode, Session>()
async function load(raw: string, next: Mode = mode, resume = false) {
  $("dojo").disabled = $("game").disabled = true
  $("endgame").disabled = $("load").disabled = $("demo").disabled = true
  $("err").textContent = ""
  try {
    const text = raw
      .replace(/^\uFEFF/, "")
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .filter(
        (l) =>
          !/^\s*[*#]|^(先手|後手|棋戦|開始日時|終了日時|対局設定|対局結果|戦型)：/.test(
            l,
          ),
      )
      .join("\n")
    const game = await api(text)
    if (mode !== next && frames.length)
      sessions.set(mode, { kif, ply, variation, reverse, trials, analyses })
    mode = next
    $("scanOpen").hidden = mode !== "dojo"
    const saved = resume && sessions.get(mode)
    $("dojo").setAttribute("aria-pressed", String(mode === "dojo"))
    $("game").setAttribute("aria-pressed", String(mode === "game"))
    trials = saved ? saved.trials : new Map()
    analyses = saved ? saved.analyses : new Map()
    kif = text
    frames = game.frames
    const n = saved
      ? saved.ply
      : game.result && game.result !== "中断"
        ? 0
        : frames.length - 1
    reverse = saved
      ? saved.reverse
      : mode === "game" && frames[n].sfen.split(" ")[1] === "w"
    $("ply").replaceChildren(
      ...frames.map(
        (f, i) => new Option((i ? i + "手目　" : "") + f.label, String(i)),
      ),
    )
    $("modal").close()
    $("input").value = ""
    await go(n, saved ? saved.variation : [])
    return true
  } catch (e) {
    $("err").textContent = message(e)
    if (!frames.length) $("modal").showModal()
  } finally {
    $("dojo").disabled = $("game").disabled = false
    $("endgame").disabled = $("load").disabled = $("demo").disabled = false
  }
}
setupEditor(names, makeCell, (text) => load(text, "dojo"))
$("open").onclick = () => {
  $("err").textContent = ""
  $("modal").showModal()
  $("input").focus()
}
$("close").onclick = () => $("modal").close()
$("load").onclick = () => load($("input").value)
$("demo").onclick = () => load(example, "game")
$("endgame").onclick = () => load(endgame, "dojo")
for (const id of ["dojo", "game"] as const) {
  $(id).onclick = () => {
    if (mode !== id)
      load(
        sessions.get(id)?.kif ?? (id === "dojo" ? endgame : example),
        id,
        true,
      )
  }
}
$("flip").onclick = () => {
  if (!current) return
  reverse = !reverse
  if (latest?.evidence && !whyPanel.hidden)
    showEvidence(latest.evidence, latest.candidates[0], myTurn(), reverse)
  renderBalance()
  renderCandidateScores()
  renderReview()
  draw()
}
$("ply").onchange = () => go(Number($("ply").value))
$("first").onclick = () => go(0)
$("last").onclick = () => go(frames.length - 1)
$("next").onclick = () => go(ply + 1)
$("prev").onclick = () => go(ply - 1)
const dojo = location.search === "?mode=dojo"
load(dojo ? endgame : example, dojo ? "dojo" : "game")
