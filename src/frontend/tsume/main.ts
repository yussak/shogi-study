import "../dismiss.ts"
import { Color, Position, formatMove, pieceTypeToSFEN } from "tsshogi"
import { onePuzzles } from "../../shared/tsumeOne.ts"
import { fivePuzzles } from "../../shared/tsumeFive.ts"
import { puzzles as threePuzzles } from "../../shared/tsume.ts"
import { names } from "../components/board.ts"
import { createTimer, duration } from "./timer.ts"

import {
  blank,
  complete,
  pieceChoices,
  prefixLength,
  type Answer,
} from "../../shared/answers.ts"

const el = (id: string) => document.getElementById(id)!
const requested = new URLSearchParams(location.search).get("tsume")
const mixed = requested === "random"
const books = { 1: onePuzzles, 3: threePuzzles, 5: fivePuzzles }
const depths = [1, 3, 5] as const
type Depth = (typeof depths)[number]
let depth: Depth = depths.find((d) => String(d) === requested) ?? 3
const modal = document.querySelector("dialog")!
type RecordState = {
  hints: number
  attempts: number
  bestMs?: number
  bestWithHint?: boolean
  result: "自力正解" | "ヒントあり正解" | "解答閲覧" | "挑戦中"
}
const fresh = (): RecordState => ({ hints: 0, attempts: 0, result: "挑戦中" })
// 手数別の一覧とランダムで同じ問題の記録を共有する。
const problems = new Map<string, { depth: Depth; index: number; storageKey: string }>()
const keysByStorage = new Map<string, string>()
for (const d of mixed ? depths : [depth]) {
  const name = { 1: "one", 3: "daily", 5: "five" }[d]
  books[d].forEach((_, index) => {
    const number = "#" + (index + 1)
    const key = mixed ? d + number : number
    const storageKey = `shogi-study:${name}:v1:${number}`
    problems.set(key, { depth: d, index, storageKey })
    keysByStorage.set(storageKey, key)
  })
}
const bookKeys = [...problems.keys()]
const cache = new Map<string, RecordState>()
let temporary = false
function readRecords() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)!
      const problemKey = keysByStorage.get(key)
      if (!problemKey) continue
      const r = JSON.parse(localStorage.getItem(key)!)
      if (
        ["自力正解", "ヒントあり正解", "解答閲覧", "挑戦中"].includes(
          r?.result,
        ) &&
        Number.isInteger(r.attempts) &&
        Number.isInteger(r.hints)
      ) {
        if (!Number.isSafeInteger(r.bestMs) || r.bestMs < 0) delete r.bestMs
        else r.bestMs = Math.floor(r.bestMs / 1000) * 1000
        cache.set(problemKey, r)
      }
    }
  } catch {
    temporary = true
  }
}
readRecords()
window.addEventListener("storage", (event) => {
  if (event.key && keysByStorage.has(event.key)) readRecords()
})
let randomOrder = false
let remaining: string[] = []
let playKey = ""
let index = 0
function statusOf(r?: RecordState) {
  if (!r || r.result === "挑戦中") return "未クリア"
  if (r.result === "自力正解") return "正解済"
  if (r.result === "ヒントあり正解") return "正解済（ヒントあり）"
  if (r.result === "解答閲覧" && r.bestMs !== undefined)
    return "解答閲覧後に正解"
  return r.result
}
let finishedMs: number | undefined
const timer = createTimer((ms) => {
  const clock = document.getElementById("clock")
  if (clock) clock.textContent = duration(ms)
})
function best(r?: RecordState) {
  return r?.bestMs === undefined
    ? "未記録"
    : duration(r.bestMs) + (r.bestWithHint ? "（ヒントあり）" : "")
}
let step = -1
let failed = false
let feedback = ""
let correct = false
let answers = blank(depth)
let showHints = false
let hints = 0
const record = () => cache.get(playKey)
function update(result?: RecordState["result"], attempt = false) {
  const key = playKey
  if (!temporary) readRecords()
  const state = record() ?? fresh()
  const first = state.result === "挑戦中"
  if (first) {
    state.hints = Math.max(hints, state.hints)
    if (attempt) state.attempts++
    if (result)
      state.result =
        result === "自力正解" && state.hints ? "ヒントあり正解" : result
  }
  if (
    attempt &&
    finishedMs !== undefined &&
    (state.bestMs === undefined || finishedMs < state.bestMs)
  ) {
    state.bestMs = finishedMs
    state.bestWithHint = !!(first ? state.hints : hints)
  } else if (!first) return
  cache.set(key, state)
  try {
    localStorage.setItem(problems.get(key)!.storageKey, JSON.stringify(state))
  } catch {
    temporary = true
  }
}
const bulb =
  '<svg viewBox="0 0 24 24"><path d="M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9ZM10 21h4"/></svg>'
const button = (id: string, label: string, cls = "") =>
  `<button class="${cls}" data-action="${id}">${label}</button>`
const piece = (code: string) =>
  `<span class="piece ${code === code.toLowerCase() ? "away" : ""} ${code.startsWith("+") ? "red" : ""}"><i>${names[code.toUpperCase()]}</i></span>`
function handRow(position: Position, color: Color) {
  const pieces = position
    .hand(color)
    .counts.filter(({ count }) => count > 0)
    .map(({ type, count }) => {
      const code = pieceTypeToSFEN(type)
      return `<span class="stock" aria-label="${names[code]}${count}枚">${piece(code)}${count > 1 ? `<b>${count}</b>` : ""}</span>`
    })
    .join("")
  return `<span class="stock-list">${pieces}</span>`
}
function diagram(position: Position, dest: string) {
  const [board] = position.sfen.split(" ")
  const cells = board.split("/").flatMap((rank, y) =>
    rank
      .replace(/\d/g, (n) => ".".repeat(+n))
      .match(/\+?./g)!
      .map((code, x) => {
        const pos = 9 - x + "abcdefghi"[y]
        const label = 9 - x + "一二三四五六七八九"[y]
        return `<div class="${pos === dest ? "active" : ""}" aria-label="${label}${code === "." ? "空き" : (code === code.toUpperCase() ? "先手" : "後手") + names[code.toUpperCase()]}">${code === "." ? "" : piece(code)}</div>`
      }),
  )
  el("board").innerHTML = cells.join("")
  el("whiteHand").innerHTML = handRow(position, Color.WHITE)
  el("hand").innerHTML = handRow(position, Color.BLACK)
}
function render() {
  const p = books[depth][index]
  const pos = Position.newBySFEN(p.sfen)!
  const moves = failed ? p.miss : p.line
  let shown = pos.clone()
  const notation = moves.map((usi, i) => {
    const move = pos.createMoveByUSI(usi)!
    const name = formatMove(pos, move).replace("☗", "▲").replace("☖", "△")
    pos.doMove(move)
    if (i + 1 === step) shown = pos.clone()
    return name
  })
  diagram(shown, step > 0 ? moves[step - 1].slice(2, 4) : "")
  const r = record()
  const hiddenDepth = mixed && !correct && step < 0
  document.body.dataset.depth = String(answers.length)
  el("title").textContent = hiddenDepth ? "ランダム" : depth + "手詰め"
  el("problemNumber").textContent = hiddenDepth ? "" : `第${index + 1}問`
  const status =
    r && r.result !== "挑戦中"
      ? `<small class="result">初回結果　${r.result} ・ ${r.attempts}回回答</small>`
      : ""
  el("timing").innerHTML =
    `<span>${r?.bestMs !== undefined ? "正解済" : statusOf(r)}</span><span>${finishedMs !== undefined ? "今回" : step >= 0 ? "計測終了" : "経過"} <b id="clock">${finishedMs !== undefined ? duration(finishedMs) : step >= 0 ? "—" : duration(timer.elapsed())}</b></span><span>最短 <b id="best">${best(r)}</b></span>`
  const nextButton = button(
    "next",
    randomOrder
      ? "次もランダム"
      : index === bookKeys.length - 1
        ? "第1問へ"
        : "次の問題",
    "primary",
  )
  const notice = temporary
    ? "<small>保存できないため、記録は今回の画面内のみです。</small>"
    : ""
  if (step >= 0) {
    el("content").innerHTML =
      `<div class="tabs"><h2>${p.theme}</h2>${button("show", "正解手順", failed ? "" : "on")}${button("miss", "失敗例", failed ? "on" : "")}</div>
    <div class="steps">${["初形", ...notation].map((n, i) => button("step" + i, n, i === step ? "on" : "")).join("")}</div>
    <p>${failed ? p.fail : p.why}</p>${notice}
    <div class="actions">${button("retry", "もう一度")}${nextButton}</div>`
    return
  }
  const reveal = button("show", "解答を見る")
  if (correct) {
    el("content").innerHTML = `<h2 id="feedback" class="good">${feedback}</h2>
    ${status}${notice}
    <div class="actions">${button("retry", "再挑戦")}${reveal}${nextButton}</div>`
    return
  }
  if (showHints) {
    const more = hints < 2 || (depth > 1 && hints === 2 && lastPrefix !== null)
    el("content").innerHTML = `<div class="hints">
    ${p.hints
      .slice(0, hints)
      .map((h, i) => "<aside><b>ヒント " + (i + 1) + "</b>" + h + "</aside>")
      .join("")}
    ${hints === 3 ? "<aside><b>ヒント 3</b>直前の回答で最初から合っていた手数は " + lastPrefix + " 手です。</aside>" : ""}</div>
    <div class="actions">${more ? button("hint", "次のヒント") : ""}${button("resume", "回答に戻る", "primary")}</div>`
    return
  }
  el("content").innerHTML =
    `<div id="answers">${answers.map(fields).join("")}</div>
  ${mixed ? `<div class="actions">
    ${answers.length > 1 ? button("shorten", "− 2手削除") : ""}
    ${answers.length < 5 ? button("extend", "＋ 2手追加") : ""}
  </div>` : ""}
  <div id="feedback" role="status">${feedback}</div>${notice}
  <div class="actions">${button("hint", bulb + "ヒント")}${button("submit", lastPrefix !== null ? "再回答する" : "回答する", "primary")}${reveal}</div>`
  function refreshPieces(from: number) {
    const choices = pieceChoices(p.sfen, answers)
    const selects = document.querySelectorAll<HTMLSelectElement>(
      '#answers [name="piece"]',
    )
    for (let i = from; i < answers.length; i++) {
      const values = Object.keys(names)
        .filter((code) => choices[i].has(code))
        .map((code) => names[code])
      const select = selects[i]
      select.replaceChildren(
        new Option("駒", ""),
        ...values.map((value) => new Option(value, value)),
      )
      if (answers[i].piece && !values.includes(answers[i].piece)) {
        answers[i].piece = answers[i].suffix = ""
        select.parentElement!.querySelector<HTMLSelectElement>(
          '[name="suffix"]',
        )!.value = ""
      }
      select.value = answers[i].piece
    }
  }
  refreshPieces(0)
  for (const field of document.querySelectorAll<HTMLSelectElement>(
    "#answers select",
  )) {
    field.disabled =
      field.name === "rank" && answers[Number(field.dataset.row)].file === "同"
    field.onchange = () => {
      const row = Number(field.dataset.row)
      const a = answers[row]
      a[field.name as keyof Answer] = field.value
      if (field.name === "file") {
        const rank =
          field.parentElement!.querySelector<HTMLSelectElement>(
            '[name="rank"]',
          )!
        rank.disabled = a.file === "同"
        if (rank.disabled) rank.value = a.rank = ""
      }
      if (row + 1 < answers.length) refreshPieces(row + 1)
      feedback = ""
      el("feedback").textContent = ""
    }
  }
}
let lastPrefix: number | null = null
function fields(a: Answer, i: number) {
  function field(name: keyof Answer, label: string, values: string[]) {
    return `<select data-row="${i}" aria-label="${i + 1}手目の${label}" name="${name}"><option value="">${name === "suffix" ? "―" : label}</option>${values.map((value) => `<option ${a[name] === value ? "selected" : ""}>${value}</option>`).join("")}</select>`
  }
  return `<div class="move"><b>${i + 1}手目 ${i % 2 ? "△" : "▲"}</b>${field("file", "筋", Array.from("１２３４５６７８９" + (i ? "同" : "")))}${field("rank", "段", Array.from("一二三四五六七八九"))}${field("piece", "駒", [])}${field("suffix", "補足", ["打", "成", "不成", "右", "左", "直", "上", "引", "寄"])}</div>`
}
function openProblem(problemKey: string) {
  el("catalog").hidden = true
  el("puzzle").hidden = false
  start(problemKey)
}
function start(problemKey: string) {
  playKey = problemKey
  finishedMs = undefined
  timer.start()
  const problem = problems.get(problemKey)!
  depth = problem.depth
  index = problem.index
  if (!mixed) reportProblem()
  step = -1
  failed = correct = false
  answers = blank(mixed ? 1 : depth)
  lastPrefix = null
  feedback = ""
  showHints = false
  hints = 0
  modal.close()
  render()
  window.scrollTo(0, 0)
}
function archive() {
  timer.stop()
  modal.close()
  el("puzzle").hidden = true
  el("catalog").hidden = false
  const rows = bookKeys
    .map((problemKey, i) => {
      const saved = cache.get(problemKey)
      const r = saved?.result === "挑戦中" ? undefined : saved
      const detail = r
        ? `<small>初回 ${r.result} ・ 回答 ${r.attempts}回 ・ ヒント ${r.hints}段階</small>`
        : ""
      return `<button data-action="pick${problemKey}" class="${r?.bestMs !== undefined ? "solved" : ""}">
      <strong>第${i + 1}問</strong>
      <span>${statusOf(r)}</span><b>${r?.bestMs === undefined ? (r ? "未記録" : "―") : best(r)}</b>${detail}</button>`
    })
    .join("")
  el("catalog").innerHTML = `<div class="catalog-head">
    <div class="heading">${button("back", "戻る")}<h1>${depth}手詰め</h1>${button("help", "使い方")}</div>
    <div class="summary"><b>正解 ${bookKeys.filter((k) => cache.get(k)?.bestMs !== undefined).length} / ${bookKeys.length}</b>${button("random", "ランダムに解く", "primary")}</div>
    <div class="columns"><span>問題番号</span><span>状態</span><span>最短タイム</span></div></div>
    <div class="archive">${rows}</div>
    <small>${temporary ? "記録はこの画面内のみです。" : "記録はこのブラウザに保存されます。"}</small>`
  window.scrollTo(0, 0)
}
el("list").onclick = () => window.parent.postMessage(mixed ? "back" : "list", "*")
function help() {
  el("modal").innerHTML = `<h2>使い方</h2>
    ${depth === 1 ? "<p>玉を詰ます１手の筋・段・駒を選びます。成れる駒を動かすときは、補足で「成」か「不成」を選びます。ヒントは２つあります。</p>" : `<p>直前の手と同じマスに指すときは、筋で「同」を選べます。盤上の同じ種類の駒もそのマスに動けるときは、持ち駒を打つ手に「打」を付けます。</p>
    <p>誤答後の３つ目のヒントで、何手目まで合っていたか確認できます。</p>`}
    <p>初回結果は、最初に正解するか「解答を見る」を開いた時点で確定します。</p>
    <p>一覧に戻ると挑戦は終了し、次は最初から解き直します。初回結果が確定するまで、回答回数とヒントの利用履歴は引き継ぎます。</p>
    <p>ヒントを見ても計測は続きます。別のタブに切り替えると一時停止します。</p>`
  modal.showModal()
  modal.scrollTop = 0
}
function pickRandom() {
  if (!remaining.length) remaining = [...bookKeys]
  const choices = remaining.filter((key) => key !== playKey)
  const pool = choices.length ? choices : remaining
  const key = pool[Math.floor(Math.random() * pool.length)]
  remaining.splice(remaining.indexOf(key), 1)
  randomOrder = true
  openProblem(key)
}
document.addEventListener("click", (event) => {
  const a = (event.target as Element).closest("button")?.dataset.action
  if (!a) return
  if (a === "back") return window.parent.postMessage("back", "*")
  if (a === "random") return pickRandom()
  if (a === "help") return help()
  if (a.startsWith("pick")) {
    const problemKey = a.slice(4)
    if (!bookKeys.includes(problemKey)) return
    randomOrder = false
    return openProblem(problemKey)
  }
  if (a === "retry") return start(playKey)
  if (a === "next")
    return randomOrder
      ? pickRandom()
      : start(bookKeys[(index + 1) % bookKeys.length])
  if (a === "extend" || a === "shorten") {
    if (a === "extend") answers.push(...blank(2))
    else answers.splice(-2)
    feedback = ""
  }
  if (a === "submit") {
    if (!complete(answers, answers.length)) {
      feedback = mixed
        ? "すべての手の筋・段・駒を入力してください。"
        : depth === 1
          ? "１手目の筋・段・駒を入力してください。"
          : (depth === 5 ? "５" : "３") + "手すべての筋・段・駒を入力してください。"
    } else {
      lastPrefix = prefixLength(books[depth][index], answers)
      correct = answers.length === depth && lastPrefix === depth
      if (correct) finishedMs = timer.stop()
      feedback = correct
        ? "正解です！"
        : "不正解です。もう一度考えてみましょう。"
      update(
        correct
          ? hints || record()?.hints
            ? "ヒントあり正解"
            : "自力正解"
          : undefined,
        true,
      )
    }
  }
  if (a === "hint") {
    if (showHints || !hints) hints++
    showHints = true
    update()
  }
  if (a === "resume") showHints = false
  if (a === "show" || a === "miss") {
    timer.stop()
    update("解答閲覧")
    failed = a === "miss"
    step = 1
  }
  if (a.startsWith("step")) step = Number(a.slice(4))
  render()
})
function reportProblem() {
  window.parent.postMessage({ type: "problem", number: index + 1 }, "*")
}
if (window.parent === window) {
  location.replace("../?tsume=" + (mixed ? "random" : depth))
} else {
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.open)
      window.parent.postMessage(mixed || el("puzzle").hidden ? "back" : "list", "*")
  })
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return
    if (mixed && event.data?.type === "stop") {
      timer.stop()
      el("puzzle").hidden = true
      return
    }
    if (event.data?.type !== "show") return
    if (mixed) {
      if (el("puzzle").hidden) pickRandom()
      return
    }
    const key = "#" + event.data.problem
    if (!bookKeys.includes(key)) return archive()
    randomOrder = false
    openProblem(key)
  })
  window.parent.postMessage("ready", "*")
}
