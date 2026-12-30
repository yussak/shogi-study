import { requiredAt } from "../shared/arrays.ts"
import { blockedThreat, unknownReason } from "../shared/moveIntent.ts"
import { readSession, saveSession, type StudySession } from "./state/session.ts"
import { setupPositions } from "./components/positions.ts"
import { setupNavigation } from "./navigation.ts"
import { showEvidence } from "./components/evidence.ts"
import {
  drawBoard,
  makeCell,
  positionName,
  names,
  promote,
} from "./components/board.ts"
import { $, message, span } from "./components/dom.ts"
import { createApi } from "./services/api.ts"
import type {
  Candidate,
  Game,
  PositionResult,
} from "../shared/types/contracts.ts"
import type { Analysis, Balance, Review, Evidence } from "./state/state.ts"

import { openComparison } from "./components/comparison.ts"
import { setupEditor } from "./components/editor.ts"
import {
  moveLabel,
  reasonFor,
  assess,
  displayScore,
  isMatedScore,
} from "./services/feedback.ts"
import { createStudyCache, analysisKey } from "./state/state.ts"
import { createAnalysisService } from "./services/analysis.ts"
import {
  hideMateForecast,
  visibleScore,
  renderBalance,
} from "./components/balance.ts"
import {
  renderCandidates,
  renderCandidateScores,
} from "./components/candidates.ts"

const example =
  "手合割：平手\n手数----指手---------消費時間--\n1 ７六歩(77)\n2 ８四歩(83)\n3 ２六歩(27)\n4 中断"
const middlegame = `手合割：平手
手数----指手---------消費時間--
1 ７六歩(77)
2 ８四歩(83)
3 ２六歩(27)
4 ８五歩(84)
5 ７七角(88)
6 ３四歩(33)
7 ８八銀(79)
8 ３二金(41)
9 ２二角成(77)
10 同　銀(31)
11 ７七銀(88)
12 ３三銀(22)
13 ２五歩(26)
14 ６二銀(71)
15 ４六歩(47)
16 ６四歩(63)
17 ４八銀(39)
18 ６三銀(62)
19 ４七銀(48)
20 ５四銀(63)
21 ５六銀(47)
22 ４二玉(51)
23 ６八玉(59)
24 ３一玉(42)
25 ７八金(69)
26 ５二金(61)
27 ３六歩(37)
28 ７四歩(73)
29 ６六歩(67)
30 ４二金(52)
31 ５八金(49)
32 ７三桂(81)
33 ３七桂(29)
34 ９四歩(93)
35 ９六歩(97)
36 １四歩(13)
37 １六歩(17)
38 ２二玉(31)
39 ７九玉(68)
40 ８一飛(82)
41 ２九飛(28)
42 ７五歩(74)
43 同　歩(76)
44 ８六歩(85)
45 中断`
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
let frames: Game["frames"][number][] = [],
  ply = 0,
  kif = "",
  reverse = false,
  version = 0
let variation: string[] = [],
  legal: string[] = [],
  source = "",
  current = ""
type StudyLine = { moves: string[]; labels: string[] }
let line: StudyLine | undefined

function checkpoint() {
  const saved = saveSession({
    kif,
    ply,
    side: reverse ? "w" : "b",
    moves: line?.moves ?? [],
    depth: variation.length,
    example: exampleRoute(),
  })
  if (!saved) $("position-message").textContent = "このブラウザでは検討を自動保存できません。"
}

function renderBranch(n: number, moves: string[]) {
  // A study line can contain consecutive moves by the same player.
  let white = requiredAt(frames, n).sfen.split(" ")[1] === "w"
  let ownMove = -1
  moves.forEach((move, index) => {
    if (move.startsWith("!")) white = !white
    if (white === reverse) ownMove = index
    white = !white
  })
  $("matta").disabled = ownMove < 0
  $("matta").onclick = () => go(n, moves.slice(0, ownMove))
  $("undo").disabled = !moves.length
  $("reset").disabled = !line
}

function recordLabel(i: number) {
  return (i ? i + "手目　" : "") + requiredAt(frames, i).label
}

function renderRecord(n: number, depth: number) {
  const single = frames.length === 1
  $("record").hidden = single
  $("branchTitle").hidden = !single
  if (single) {
    $("branchTitle").textContent = line?.labels.at(-1) ?? "開始局面"
    return
  }
  // During review the arrows follow the study line, including its starting position.
  const labels = line
    ? [recordLabel(n), ...line.labels]
    : frames.map((_, i) => recordLabel(i))
  const index = line ? depth : n
  $("ply").replaceChildren(
    ...labels.map((label, i) => new Option(label, String(i))),
  )
  $("ply").selectedIndex = index
  $("prev").disabled = $("first").disabled = index === 0
  $("next").disabled = $("last").disabled = index === labels.length - 1
}
// 通信失敗は各処理で表示する。同期イベントから開始した処理の予期しない例外も残す。
function reportStudyError(error: unknown) {
  console.error(error)
  $("position-message").textContent = message(error)
}
function play(move: string) {
  if (!legal.includes(move)) return
  if ($("surface").getBoundingClientRect().top < 0)
    $("surface").scrollIntoView({ block: "start" })
  go(ply, [...variation, move], { afterMove: true }).catch(reportStudyError)
}
$("undo").onclick = () => go(ply, variation.slice(0, -1))
$("reset").onclick = () => go(ply)
function draw() {
  drawBoard(
    current,
    reverse,
    variation.at(-1) || requiredAt(frames, ply).move,
    source,
    legal,
    (from) => {
      source = from
    },
    play,
  )
}
const api = createApi(() => version)
const cache = createStudyCache()
const { analysis, evaluate } = createAnalysisService(
  api,
  cache,
  () => version,
  () => kif,
)
function myTurn() {
  return (current.split(" ")[1] === "w") === reverse
}

let deferredBalance: (() => Promise<void>) | undefined
let latest: Balance | undefined,
  reviewState: Review | undefined,
  balanceTimer: number | undefined
const whyButton = $("whyButton")
const whyPanel = $("whyPanel")

async function investigate(
  n: number,
  moves: string[],
  token: number,
  root: Analysis,
) {
  const first = root.candidates[0]
  if (!first) throw Error("解説できる候補手がありません。")
  const facts: Evidence = await api(kif, n, token, {
    variation: moves,
    outlookMoves: root.candidates.map((c) => c.move),
    outlookLine: first.pv.slice(0, 16),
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
    const candidate = root.candidates.find((c) => c.move === plan.move)
    if (
      candidate?.reason === unknownReason &&
      facts.threat &&
      plan.reply &&
      plan.reply.move !== facts.threat.move
    ) {
      const reason = blockedThreat(current, plan.move, facts.threat.move)
      if (reason) candidate.reason = reason
    }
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
      renderCandidateScores(root.candidates, myTurn())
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
// Compare replies at the same depth. Their scores belong to the opponent.
async function reviewMove(
  n: number,
  moves: string[],
  position: PositionResult,
  data: Analysis,
  token: number,
) {
  const reply = data.candidates[0]
  if (!position.lastReason || (!reply && data.terminal !== "mate")) return
  const frame = frames[n]
  if (!frame) return
  const step = moves.at(-1) || frame.move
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
  let reason = position.lastReason
  if (data.reviewReason !== undefined || reason === unknownReason) {
    const candidate = before?.candidates.find((c) => c.move === move)
    const line = [candidate?.reason, data.reviewReason].find((r) => r && r !== unknownReason)
    if (line) reason = reason === unknownReason ? line : reason + line
  }
  const entry = {
    move,
    label: position.labels.at(-1) || frame.label,
    reason,
    before,
    reply,
    trial: !!moves.length,
    otherTurn,
  }
  const pair = cache.recordTrial(key, entry)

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
      ? visibleScore(item.reply.score, myTurn())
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
const minReplyMs = 500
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
    // Keep the current position visible while the engine searches, even on cache hits.
    const [data] = await Promise.all([
      analysis(n, moves, token),
      new Promise<void>((resolve) => setTimeout(resolve, minReplyMs)),
    ])
    if (token !== version) return
    const move = data.candidates[0]?.move
    if (!move || move.startsWith("!") || !legal.includes(move)) {
      cache.invalidate(analysisKey(n, moves))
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
    review,
    restoreLine,
  }: {
    expandMove?: string
    afterMove?: boolean
    review?: StudyLine
    restoreLine?: string[]
  } = {},
) {
  clearTimeout(balanceTimer)
  deferredBalance = undefined
  $("mySide").disabled = true
  const token = ++version
  $("position-actions").inert = true
  $("position-message").textContent = ""
  source = ""
  legal = []
  reviewState = undefined
  latest = undefined
  whyButton.hidden = whyPanel.hidden = true
  whyButton.setAttribute("aria-expanded", "false")
  whyButton.textContent = "形勢の理由を見る"
  whyPanel.replaceChildren()
  renderBalance(latest, myTurn())
  $("review").hidden = true

  reply.hidden = true
  $("replyError").textContent = ""
  $("list").inert = false
  const previousButton = document.querySelector<HTMLButtonElement>("#analyze")
  if (afterMove && previousButton) previousButton.disabled = true
  else $("list").textContent = "読み込み中…"
  $("surface").inert = true
  $("record").inert = true
  try {
    const position = await api(kif, n, token, {
      variation: moves,
      positionOnly: true,
    })
    if (token !== version) return
    // Rebuild labels for moves ahead of the cursor without playing them.
    const linePosition = restoreLine
      ? await api(kif, n, token, { variation: restoreLine, positionOnly: true })
      : position
    if (token !== version) return
    $("mySide").disabled = false
    current = position.sfen
    renderBalance(latest, myTurn())
    legal = position.legal
    variation = moves
    ply = n
    $("position-actions").inert = false
    $("surface").inert = false
    $("record").inert = false
    line = review
    const steps = restoreLine ?? moves
    if (!line && steps.length) {
      const labels = steps.map((move, i) => {
        const label = moveLabel(move, requiredAt(linePosition.labels, i))
          .replace(/^☗/, "▲")
          .replace(/^☖/, "△")
        return n + i + 1 + "手目 " + label
      })
      line = { moves: steps, labels }
    }
    checkpoint()
    renderRecord(n, moves.length)
    $("mySide").onchange = () => {
      reverse = $("mySide").value === "w"
      checkpoint()
      if ($("surface").inert) return go(n, moves, { review: line })
      source = ""
      draw()
      renderBranch(n, moves)
      reply.hidden = myTurn() || !legal.some((move) => !move.startsWith("!"))
      $("replyError").textContent = ""
      renderBalance(latest, myTurn())
      renderCandidateScores(latest?.candidates, myTurn())
      renderReview()
      if (latest?.evidence && !whyPanel.hidden)
        showEvidence(latest.evidence, latest.candidates[0], myTurn(), reverse)
    }
    renderBranch(n, moves)
    draw()
    if (moves.length >= 256) {
      legal = []
      $("list").textContent =
        "検討は256手までです。一手戻るか、開始局面に戻ってください。"
      return
    }
    const button = document.createElement("button")
    reply.disabled = false
    reply.hidden = myTurn() || !legal.some((move) => !move.startsWith("!"))
    reply.onclick = () => requestReply(n, moves, token)
    button.id = "analyze"
    button.className = "primary"
    button.textContent = "候補手を見る"
    // A quick score must never replace a full search or populate the move list.
    let full: Promise<Analysis> | undefined
    function updateBalance(data: Balance) {
      latest = data
      renderBalance(latest, myTurn())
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
    const cached = cache.balance(key)
    if (cached) updateBalance(cached)
    else if (!(afterMove && !reply.hidden)) {
      const evaluateWhenVisible = async () => {
        if ($("workspace").hidden) {
          deferredBalance = evaluateWhenVisible
          return
        }
        try {
          const result = await evaluate(n, moves, token)
          if (token !== version || full) return
          cache.saveScore(key, result)
          updateBalance(result)
        } catch {
          if (token === version && !full) {
            $("balance").classList.remove("pending")
            $("outlook").textContent = "取得失敗"
            $("balance").classList.add("failed")
          }
        }
      }
      balanceTimer = setTimeout(() => {
        evaluateWhenVisible().catch(reportStudyError)
      }, 300)
    }
    button.onclick = () =>
      showCandidates(n, moves, position, token, expandMove, fullAnalysis)
    $("list").replaceChildren(button)
    if (afterMove && !reply.hidden) void requestReply(n, moves, token)
  } catch (e) {
    if (token !== version) return
    $("record").inert = false
    $("ply").selectedIndex = line ? variation.length : ply
    const retry = document.createElement("button")
    retry.textContent = "再読み込み"
    retry.onclick = () => go(n, moves, { expandMove, afterMove, review, restoreLine })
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
    const lineOnly = isMatedScore(data.candidates[0]?.score)
    if (!lineOnly) void reviewMove(n, moves, position, data, token)
    if (data.terminal) {
      $("list").textContent =
        data.terminal === "mate" ? "詰みです。" : "合法手がありません。"
      return
    }
    renderCandidates({
      candidates: data.candidates,
      legal,
      lineOnly,
      expandMove,
      play,
      onCompare: (c) => {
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
      },
    })
    renderCandidateScores(latest?.candidates, myTurn())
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
// Determine the player's side locally before stripping player names from KIF.
function playerSide(raw: string) {
  const players = [
    ...raw
      .replace(/^\uFEFF/, "")
      .matchAll(
        /^[ \t　]*(先手|後手)[ \t　]*[：:][ \t　]*プレイヤー(?:[ \t　]*(?:\(R\d+\)|（R\d+）))?[ \t　]*$/gm,
      ),
  ]
  return players.length === 1 && players[0]?.[1] === "後手" ? "w" : "b"
}
function setLoading(pending: boolean) {
  $("mySide").disabled = pending
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    "#sources button, #load, #debugExamples button",
  ))
    button.disabled = pending
}
let loading = 0
async function load(
  raw: string,
  side: string = playerSide(raw),
  session?: StudySession,
) {
  const request = ++loading
  const page = location.href
  $("source-error").textContent = ""
  setLoading(true)
  $("err").textContent = ""
  try {
    const text = raw
      .replace(/^\uFEFF/, "")
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .filter(
        (l) =>
          !/^\s*[*#]|^\s*(先手|後手|棋戦|開始日時|終了日時|対局設定|対局結果|戦型)\s*[：:]/.test(
            l,
          ),
      )
      .join("\n")
    const game = await api(text)
    if (request !== loading || page !== location.href) return false
    if (!game.frames[0]) throw Error("棋譜に開始局面がありません。")
    if (session && !game.frames[session.ply]) throw Error("保存した手数を復元できません。")
    cache.clear()
    kif = text
    frames = game.frames
    const n = game.result && game.result !== "中断" ? 0 : frames.length - 1
    reverse = side === "w"
    $("mySide").value = side
    deferredBalance = undefined
    if ($("workspace").hidden) enterStudy()
    $("input").value = ""
    if (session) {
      const { ply, moves, depth } = session
      await go(ply, moves.slice(0, depth), {
        restoreLine: depth < moves.length ? moves : undefined,
      })
    } else await go(n)
    return true
  } catch (e) {
    if (request !== loading || page !== location.href) return false
    $("err").textContent = message(e)
    if (!$("sources").hidden) $("source-error").textContent = message(e)
    if (!$("workspace").hidden) $("position-message").textContent = message(e)
    if (!$("workspace").hidden && !frames.length) $("modal").showModal()
  } finally {
    if (request === loading) setLoading(false)
  }
}
setupPositions(() => ({ sfen: current, side: $("mySide").value }), load)
const initial = "手合割：平手\n手数----指手---------消費時間--"
const openEditor = setupEditor(names, makeCell, load)
$("load").onclick = () => load($("input").value)
$("demo").onclick = () => load(example, "w")
$("middlegame").onclick = () => load(middlegame)
$("endgame").onclick = () => load(endgame)
function navigateRecord(index: number) {
  if (line) return go(ply, line.moves.slice(0, index), { review: line })
  return go(index)
}
$("ply").onchange = () => navigateRecord($("ply").selectedIndex)
$("first").onclick = () => navigateRecord(0)
$("last").onclick = () => navigateRecord($("ply").length - 1)
$("next").onclick = () => navigateRecord($("ply").selectedIndex + 1)
$("prev").onclick = () => navigateRecord($("ply").selectedIndex - 1)
function exampleRoute() {
  const params = new URLSearchParams(location.search)
  return params.get("example") ?? (params.get("mode") === "dojo" ? "endgame" : null)
}

async function beginStudy() {
  if (frames.length) {
    const resume = deferredBalance
    deferredBalance = undefined
    await resume?.()
    return
  }
  const route = exampleRoute()
  const session = readSession()
  // A newly opened example starts fresh. Reloading that example resumes it.
  const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined
  if (session && (!route || (route === session.example && navigation?.type === "reload"))) {
    await load(session.kif, session.side, session)
    return
  }
  if (route === "opening") {
    $("record").hidden = false
    await load(example, "w")
  } else if (route === "middlegame") await load(middlegame)
  else if (route === "endgame")
    await load(endgame)
  else await load(initial)
}
const enterStudy = setupNavigation(
  openEditor,
  () => {
    beginStudy().catch(reportStudyError)
  },
  () => frames.length > 0 || !!readSession(),
)
