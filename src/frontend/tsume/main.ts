import "../dismiss.ts"
import { Color, Position, formatMove, pieceTypeToSFEN } from "tsshogi"
import { puzzles } from "../../shared/tsume.ts"
import { names } from "../components/board.ts"
import { createTimer, duration } from "./timer.ts"
import { landscape } from "./landscape.ts"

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
      if (!/^\d{4}-\d\d-\d\d$/.test(date)) continue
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
let playDate = today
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
let hints = 0
const record = () => cache.get(playDate)
function update(result?: RecordState["result"], attempt = false) {
  const key = playDate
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
  el("progress").innerHTML =
    `<span><time datetime="${playDate}">${label(playDate)}</time> <small>${playDate === today ? "今日 ・ " : ""}${statusOf(r)}</small></span>${button("history", "学習記録")}`
  el("scene").hidden = step >= 0 || hints > 0
  el("lesson").classList.toggle("review", step >= 0)
  const status =
    r && r.result !== "挑戦中"
      ? `<small class="result">初回結果　${r.result} ・ ${r.attempts}回回答</small>`
      : ""
  const timing = `<div class="timing"><span>${finishedMs !== undefined ? "今回" : step >= 0 ? "計測終了" : "経過"} <b id="clock">${finishedMs !== undefined ? duration(finishedMs) : step >= 0 ? "—" : duration(timer.elapsed())}</b></span><span>最短 <b id="best">${best(r)}</b></span></div>`
  const previousButton = playDate > "1970-01-01"
    ? button("next", "前日の問題", "primary")
    : button("today", "今日の一問へ", "primary")
  const notice = temporary
    ? "<small>保存できないため、記録は今回の画面内のみです。</small>"
    : ""
  if (step >= 0) {
    el("content").innerHTML = `<h2>${p.theme}</h2>${timing}
    <div class="tabs">${button("show", "正解手順", failed ? "" : "on")}${button("miss", "失敗例", failed ? "on" : "")}</div>
    <div class="steps">${["初形", ...notation].map((n, i) => button("step" + i, n, i === step ? "on" : "")).join("")}</div>
    <p>${failed ? p.fail : p.why}</p>${status}${notice}
    <div class="actions">${button("retry", "もう一度")}${previousButton}</div>`
    return
  }
  el("content").innerHTML = `<h1>３手詰<span>先手番</span></h1>
  ${timing}<div class="instruction">盤を動かさずに、玉方の応手も含めて入力します。</div>
  <div id="answers">${answers.map(fields).join("")}</div>
  <div id="feedback" role="status" class="${correct ? "good" : ""}">${feedback}</div>
  ${improved ? "<strong>自己ベスト更新！</strong>" : ""}${status}${notice}
  ${p.hints
    .slice(0, hints)
    .map((h, i) => "<aside><b>ヒント " + (i + 1) + "</b>" + h + "</aside>")
    .join("")}
  ${hints === 3 && !correct ? "<aside><b>ヒント 3</b>直前の回答で最初から合っていた手数は " + lastPrefix + " 手です。</aside>" : ""}
  <div class="actions">${correct ? button("retry", "再挑戦") + previousButton : button("submit", lastPrefix !== null ? "再回答する" : "回答する", "primary")}</div>
  <div class="tools">${!correct && hints < 3 && (hints < 2 || lastPrefix !== null) ? button("hint", bulb + (hints ? "次のヒント" : "ヒント")) : ""}${button("show", "解答を見る")}</div>`
  for (const field of document.querySelectorAll<HTMLSelectElement>(
    "#answers select",
  )) {
    field.disabled =
      correct ||
      (field.name === "rank" &&
        answers[Number(field.dataset.row)].file === "同")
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
function start(date: string) {
  playDate = date
  finishedMs = undefined
  improved = false
  timer.start()
  index = dailyIndex(date, puzzles.length)
  step = -1
  failed = correct = false
  answers = blank()
  lastPrefix = null
  feedback = ""
  hints = 0
  modal.close()
  render()
  window.scrollTo(0, 0)
}
function historyList() {
  const dates = [...cache.keys()]
    .filter((k) => k <= today)
    .sort()
    .reverse()
  const rows = dates
    .map((d) => {
      const r = cache.get(d)!
      return `<li><div><b>${label(d)}</b><small>初回 ${r.result} ・ 回答 ${r.attempts}回 ・ ヒント ${r.hints}段階</small><span>最短 ${best(r)}</span></div>${button("date" + d, "再挑戦")}</li>`
    })
    .join("")
  el("modal").innerHTML = `<h2>学習記録</h2><p>今日の一問　${today}</p>
 <ul>${rows || "<li>まだ記録はありません。</li>"}</ul>
 <small>${temporary ? "この画面内だけで記録しています。" : "このブラウザに保存されます。"}</small>${button("today", "今日の一問へ", "primary")}`
  modal.showModal()
}
el("scene").innerHTML = landscape()
let month = ""
function archive(first: string) {
  month = first.slice(0, 7)
  const [year, m] = month.split("-").map(Number)
  const end =
    month === today.slice(0, 7)
      ? Number(today.slice(-2))
      : new Date(Date.UTC(year, m, 0)).getUTCDate()
  const rows = Array.from({ length: end }, (_, i) => {
    const date = month + "-" + String(end - i).padStart(2, "0")
    const r = cache.get(date)
    const done = r?.result === "自力正解" || r?.result === "ヒントあり正解"
    return `<button data-action="pick${date}" class="${done ? "solved" : ""}" ${date === playDate ? 'aria-current="date"' : ""}><time datetime="${date}">${label(date)}${date === today ? " ・ 今日" : ""}</time><span>${statusOf(r)}</span></button>`
  }).join("")
  el("modal").innerHTML = `<h2>問題一覧</h2>
 <div class="months"><button data-action="older" ${month === "1970-01" ? "disabled" : ""}>前月</button><b>${year}年${m}月</b><button data-action="newer" ${month === today.slice(0, 7) ? "disabled" : ""}>翌月</button></div>
 <div class="archive">${rows}</div>
 <small>全6問を6日ごとに繰り返します。</small>
 ${button("today", "今日の一問へ", "primary")}`
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
el("list").onclick = () => archive(playDate)
el("help").onclick = () => {
  el("modal").innerHTML =
    `<h2>使い方</h2><p>先手の王手、玉方の応手、詰めの一手を入力します。盤の上に後手（玉方）、下に先手の持ち駒と枚数を表示します。</p><p>同じ場所へ指すときは筋で「同」を選べます。最後の欄は「打」「成」などの指定です。盤上の駒と区別が必要な場合は「打」を選びます。</p><p>不正解でも答えは出ません。ヒントは着眼点、狙いの順で、誤答後はさらに何手目まで合っていたか確認できます。</p><p>毎日、端末の午前０時に全６問から順に出題します。「問題一覧」で日付を選ぶと、未挑戦の過去の問題も解けます。初回結果は最初の正解か解答閲覧で確定します。</p><p>問題を開いてから正解するまでを計測します。誤答やヒントでも計測は続きます。検討画面に戻るかタブを隠すと一時停止します。学習記録から過去の問題にも再挑戦でき、日付ごとに最短タイムだけが残ります。</p>`
  modal.showModal()
}
function changeDay() {
  const day = dayKey()
  if (day === today) return false
  today = day
  start(today)
  return true
}
window.addEventListener("focus", changeDay)
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) changeDay()
})
setInterval(changeDay, 30000)
document.addEventListener("click", (event) => {
  const a = (event.target as Element).closest("button")?.dataset.action
  if (!a || changeDay()) return
  if (a === "history") return historyList()
  if (a === "older" || a === "newer") {
    const [year, m] = month.split("-").map(Number)
    return archive(
      new Date(Date.UTC(year, m + (a === "older" ? -2 : 0), 1)).toISOString(),
    )
  }
  if (a.startsWith("date")) return start(a.slice(4))
  if (a === "today" || a.startsWith("pick")) {
    const date = a === "today" ? today : a.slice(4)
    return date === playDate ? modal.close() : start(date)
  }
  if (a === "retry") return start(playDate)
  if (a === "next")
    return start(
      new Date(Date.parse(playDate) - 86400000).toISOString().slice(0, 10),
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
    hints++
    update()
  }
  if (a === "show" || a === "miss") {
    timer.stop()
    update("解答閲覧")
    failed = a === "miss"
    step = 1
  }
  if (a.startsWith("step")) step = Number(a.slice(4))
  render()
})
start(today)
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
  document.querySelector(".brand")!.addEventListener("click", (event) => {
    event.preventDefault()
    window.parent.postMessage("close-tsume", "*")
  })
}
window.addEventListener("message", (event) => {
  if (
    event.source === window.parent &&
    event.data === "dismiss-dialog" &&
    modal.open
  )
    modal.close()
})
