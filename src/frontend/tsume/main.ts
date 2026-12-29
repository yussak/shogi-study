import "../dismiss.ts"
import { Color, Position, formatMove, pieceTypeToSFEN } from "tsshogi"
import { puzzles } from "../../shared/tsume.ts"
import { names } from "../components/board.ts"
import { createTimer, duration } from "./timer.ts"

import {
  blank,
  complete,
  dayKey,
  dailyIndex,
  prefixLength,
  type Answer,
} from "../../shared/answers.ts"

const el = (id: string) => document.getElementById(id)!
const modal = document.querySelector("dialog")!
type RecordState = {
  hints: number
  attempts: number
  bestMs?: number
  bestWithHint?: boolean
  result: "自力正解" | "ヒントあり正解" | "解答閲覧" | "挑戦中"
}
const fresh = (): RecordState => ({ hints: 0, attempts: 0, result: "挑戦中" })
const storageKey = "shogi-study:daily:v1:"
const cache = new Map<string, RecordState>()
let temporary = false
function readRecords() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)!
      if (!key.startsWith(storageKey)) continue
      const date = key.slice(storageKey.length)
      if (!/^(?:\d{4}-\d\d-\d\d|#[1-9]\d*)$/.test(date)) continue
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
        cache.set(date, r)
      }
    }
  } catch {
    temporary = true
  }
}
readRecords()
window.addEventListener("storage", (event) => {
  if (event.key?.startsWith(storageKey)) readRecords()
})
let today = dayKey()
// 日付のキーは既存の記録を維持し、番号別の記録には # を付ける。
const bookKeys = puzzles.map((_, i) => "#" + (i + 1))
let numbered = true
let randomOrder = false
let remaining: string[] = []
let playKey = today
let index = dailyIndex(today, puzzles.length)
function label(date: string) {
  return new Intl.DateTimeFormat("ja-JP", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
    timeZone: "UTC",
  }).format(new Date(date + "T00:00:00Z"))
}
function statusOf(r?: RecordState) {
  if (!r) return "未挑戦"
  if (r.result === "自力正解") return "正解済"
  if (r.result === "ヒントあり正解") return "正解済（ヒントあり）"
  if (r.result === "解答閲覧" && r.bestMs !== undefined)
    return "解答閲覧後に正解"
  return r.result
}
let finishedMs: number | undefined
let improved = false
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
let answers = blank()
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
    improved = state.bestMs !== undefined
    state.bestMs = finishedMs
    state.bestWithHint = !!(first ? state.hints : hints)
  } else if (!first) return
  cache.set(key, state)
  try {
    localStorage.setItem(storageKey + key, JSON.stringify(state))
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
  const p = puzzles[index]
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
  el("date").textContent = numbered ? `第${index + 1}問` : label(playKey)
  const status =
    r && r.result !== "挑戦中"
      ? `<small class="result">初回結果　${r.result} ・ ${r.attempts}回回答</small>`
      : ""
  el("timing").innerHTML =
    `<span>${numbered ? "" : playKey === today ? "今日・" : "過去問・"}${r?.bestMs !== undefined ? "正解済" : statusOf(r)}</span><span>${finishedMs !== undefined ? "今回" : step >= 0 ? "計測終了" : "経過"} <b id="clock">${finishedMs !== undefined ? duration(finishedMs) : step >= 0 ? "—" : duration(timer.elapsed())}</b></span><span>最短 <b id="best">${best(r)}</b></span>`
  const previousButton = numbered
    ? button(
        "next",
        randomOrder
          ? "次もランダム"
          : index === puzzles.length - 1
            ? "第1問へ"
            : "次の問題",
        "primary",
      )
    : playKey > "1970-01-01"
      ? button("next", "前日の問題", "primary")
      : button("today", "今日の一問へ", "primary")
  const notice = temporary
    ? "<small>保存できないため、記録は今回の画面内のみです。</small>"
    : ""
  if (step >= 0) {
    el("content").innerHTML =
      `<div class="tabs"><h2>${p.theme}</h2>${button("show", "正解手順", failed ? "" : "on")}${button("miss", "失敗例", failed ? "on" : "")}</div>
    <div class="steps">${["初形", ...notation].map((n, i) => button("step" + i, n, i === step ? "on" : "")).join("")}</div>
    <p>${failed ? p.fail : p.why}</p>${notice}
    <div class="actions">${button("retry", "もう一度")}${previousButton}</div>`
    return
  }
  const reveal = button("show", "解答を見る")
  if (correct) {
    el("content").innerHTML = `<h2 id="feedback" class="good">${feedback}</h2>
    ${improved ? "<strong>自己ベスト更新！</strong>" : ""}${status}${notice}
    <div class="actions">${button("retry", "再挑戦")}${reveal}${previousButton}</div>`
    return
  }
  if (showHints) {
    const more = hints < 2 || (hints === 2 && lastPrefix !== null)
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
  <div id="feedback" role="status">${feedback}</div>${notice}
  <div class="actions">${button("hint", bulb + "ヒント")}${button("submit", lastPrefix !== null ? "再回答する" : "回答する", "primary")}${reveal}</div>`
  for (const field of document.querySelectorAll<HTMLSelectElement>(
    "#answers select",
  )) {
    field.disabled =
      field.name === "rank" && answers[Number(field.dataset.row)].file === "同"
    field.onchange = () => {
      const a = answers[Number(field.dataset.row)]
      a[field.name as keyof Answer] = field.value
      if (field.name === "file") {
        const rank =
          field.parentElement!.querySelector<HTMLSelectElement>(
            '[name="rank"]',
          )!
        rank.disabled = a.file === "同"
        if (rank.disabled) rank.value = a.rank = ""
      }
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
  return `<div class="move"><b>${i + 1}手目 ${i === 1 ? "△" : "▲"}</b>${field("file", "筋", Array.from("１２３４５６７８９" + (i ? "同" : "")))}${field("rank", "段", Array.from("一二三四五六七八九"))}${field("piece", "駒", Object.values(names))}${field("suffix", "補足", ["打", "成", "不成", "右", "左", "直", "上", "引", "寄"])}</div>`
}
let started = false
const canResume = (date: string) =>
  date === playKey && started && !correct && step < 0
function openProblem(date: string) {
  el("catalog").hidden = true
  el("puzzle").hidden = false
  window.scrollTo(0, 0)
  if (canResume(date)) {
    timer.resume()
    render()
    return
  }
  start(date)
}
function start(date: string) {
  started = true
  playKey = date
  finishedMs = undefined
  improved = false
  timer.start()
  index = numbered ? bookKeys.indexOf(date) : dailyIndex(date, puzzles.length)
  step = -1
  failed = correct = false
  answers = blank()
  lastPrefix = null
  feedback = ""
  showHints = false
  hints = 0
  modal.close()
  render()
  window.scrollTo(0, 0)
}
let month = ""
function archive(first: string) {
  timer.stop()
  modal.close()
  el("puzzle").hidden = true
  el("catalog").hidden = false
  month = numbered ? today.slice(0, 7) : first.slice(0, 7)
  const [year, m] = month.split("-").map(Number)
  const end =
    month === today.slice(0, 7)
      ? Number(today.slice(-2))
      : new Date(Date.UTC(year, m, 0)).getUTCDate()
  const keys = numbered
    ? bookKeys
    : Array.from(
        { length: end },
        (_, i) => month + "-" + String(end - i).padStart(2, "0"),
      )
  const rows = keys
    .map((date, i) => {
      const r = cache.get(date)
      const status = canResume(date) && !r ? "中断中" : statusOf(r)
      const detail = r
        ? `<small>初回 ${r.result} ・ 回答 ${r.attempts}回 ・ ヒント ${r.hints}段階</small>`
        : ""
      return `<button data-action="pick${date}" class="${r?.bestMs !== undefined ? "solved" : ""}" ${date === today ? 'aria-current="date"' : ""}>
      ${numbered ? `<strong>第${i + 1}問</strong>` : `<time datetime="${date}">${label(date).replace(/^.*年/, "")}${date === today ? " 今日" : ""}</time>`}
      <span>${status}</span><b>${r?.bestMs === undefined ? (r ? "未記録" : "―") : best(r)}</b>${detail}</button>`
    })
    .join("")
  el("catalog").innerHTML = `<div class="catalog-head">
    <div class="heading"><h1>3手詰　問題一覧</h1>${button("help", "使い方")}</div>
    <div class="tabs modes"><button data-action="book" aria-pressed="${numbered}">問題集（全${puzzles.length}問）</button><button data-action="daily" aria-pressed="${!numbered}">日付別</button></div>
    ${numbered ? `<div class="months"><b>正解 ${keys.filter((k) => cache.get(k)?.bestMs !== undefined).length} / ${keys.length}</b>${button("random", "ランダムに解く", "primary")}</div>` : `<div class="months"><button data-action="older" ${month === "1970-01" ? "disabled" : ""}>前月</button><b>${year}年${m}月</b><button data-action="newer" ${month === today.slice(0, 7) ? "disabled" : ""}>翌月</button></div>`}
    <div class="columns"><span>${numbered ? "問題番号" : "日付"}</span><span>状態</span><span>最短タイム</span></div></div>
    <div class="archive">${rows}</div>
    <small>${temporary ? "記録はこの画面内のみです。" : "記録はこのブラウザに保存されます。"}</small>`
  window.scrollTo(0, 0)
}
el("list").onclick = () => archive(playKey)
function help() {
  el("modal").innerHTML = `<h2>使い方</h2>
    <p>直前の手と同じマスに指すときは、筋で「同」を選べます。盤上の同じ種類の駒もそのマスに動けるときは、持ち駒を打つ手に「打」を付けます。</p>
    <p>誤答後の３つ目のヒントで、何手目まで合っていたか確認できます。</p>
    <p>初回結果は、最初に正解するか「解答を見る」を開いた時点で確定します。再挑戦で更新できるのは最短タイムです。問題集は問題番号ごと、日付別は日付ごとに記録します。</p>
    <p>ヒントを見ても計測は続きます。一覧や検討に戻るか、別のタブに切り替えると一時停止します。</p>`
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
function changeDay() {
  const day = dayKey()
  if (day === today) return false
  today = day
  if (numbered) return true
  if (!el("catalog").hidden) archive(today)
  else render()
  return true
}
window.addEventListener("focus", changeDay)
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) changeDay()
})
setInterval(changeDay, 30000)
document.addEventListener("click", (event) => {
  const a = (event.target as Element).closest("button")?.dataset.action
  if (!a) return
  changeDay()
  if (a === "book" || a === "daily") {
    numbered = a === "book"
    return archive(today)
  }
  if (a === "random") return pickRandom()
  if (a === "help") return help()
  if (a === "older" || a === "newer") {
    const [year, m] = month.split("-").map(Number)
    return archive(
      new Date(Date.UTC(year, m + (a === "older" ? -2 : 0), 1)).toISOString(),
    )
  }
  if (a === "today" || a.startsWith("pick")) {
    const date = a === "today" ? today : a.slice(4)
    randomOrder = false
    return openProblem(date)
  }
  if (a === "retry") return start(playKey)
  if (a === "next" && numbered)
    return randomOrder
      ? pickRandom()
      : start(bookKeys[(index + 1) % bookKeys.length])
  if (a === "next")
    return start(
      new Date(Date.parse(playKey) - 86400000).toISOString().slice(0, 10),
    )
  if (a === "submit") {
    if (!complete(answers)) {
      feedback = "３手すべての筋・段・駒を入力してください。"
    } else {
      lastPrefix = prefixLength(puzzles[index], answers)
      correct = lastPrefix === 3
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
archive(today)
if (window.parent === window) {
  location.replace("../?tsume=3")
} else {
  document.addEventListener("pointerdown", () =>
    window.parent.postMessage("dismiss-menu", "*"),
  )
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.open)
      window.parent.postMessage("close-tsume", "*")
  })
}
window.addEventListener("message", (event) => {
  if (event.source === window.parent && event.data === "show-archive")
    return archive(today)
  if (
    event.source === window.parent &&
    event.data === "dismiss-dialog" &&
    modal.open
  )
    modal.close()
})
