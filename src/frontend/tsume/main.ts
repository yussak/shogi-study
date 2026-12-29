import { Position, formatMove } from "tsshogi"
import { puzzles } from "../../shared/tsume.ts"
import { names } from "../components/board.ts"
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
      )
        cache.set(date, r)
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
const daily = () => dailyIndex(today, puzzles.length)
let index = daily()
let step = -1
let failed = false
let feedback = ""
let correct = false
let answers = blank()
let hints = 0
const record = () => cache.get(index === daily() ? today : "practice" + index)
function update(result?: RecordState["result"], attempt = false) {
  const key = index === daily() ? today : "practice" + index
  const state = record() ?? fresh()
  if (state.result !== "挑戦中") return
  state.hints = Math.max(hints, state.hints)
  if (attempt) state.attempts++
  if (result) state.result = result
  cache.set(key, state)
  if (key === today)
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
function diagram(sfen: string, dest: string) {
  const [board, , hand] = sfen.split(" ")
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
  el("hand").innerHTML =
    "<span>持ち駒</span>" +
    (hand.match(/[A-Z]/g)?.map(piece).join("") || "なし")
}
function render() {
  const p = puzzles[index]
  const pos = Position.newBySFEN(p.sfen)!
  const moves = failed ? p.miss : p.line
  let shown = pos.sfen
  const notation = moves.map((usi, i) => {
    const move = pos.createMoveByUSI(usi)!
    const name = formatMove(pos, move).replace("☗", "▲").replace("☖", "△")
    pos.doMove(move)
    if (i + 1 === step) shown = pos.sfen
    return name
  })
  diagram(shown, step > 0 ? moves[step - 1].slice(2, 4) : "")
  const r = record()
  const isDaily = index === daily()
  el("progress").innerHTML =
    `<span>${isDaily ? "今日の一問" : "自由練習"} <small>${isDaily ? today.slice(5).replace("-", "月") + "日" : ""}　第${index + 1}問</small></span>${button("history", "学習記録")}`
  el("scene").hidden = step >= 0 || hints > 0
  el("lesson").classList.toggle("review", step >= 0)
  const status =
    r && r.result !== "挑戦中"
      ? `<small class="result">${isDaily ? "今日の記録" : "初回結果"}　${r.result} ・ ${r.attempts}回回答</small>`
      : ""
  const notice = temporary
    ? "<small>保存できないため、記録は今回の画面内のみです。</small>"
    : ""
  if (step >= 0) {
    el("content").innerHTML = `<h2>${p.theme}</h2>
    <div class="tabs">${button("show", "正解手順", failed ? "" : "on")}${button("miss", "失敗例", failed ? "on" : "")}</div>
    <div class="steps">${["初形", ...notation].map((n, i) => button("step" + i, n, i === step ? "on" : "")).join("")}</div>
    <p>${failed ? p.fail : p.why}</p>${status}${notice}
    <div class="actions">${button("retry", "もう一度")}${button("next", "次の問題", "primary")}</div>`
    return
  }
  el("content").innerHTML = `<h1>３手詰<span>先手番</span></h1>
  <div class="instruction">盤を動かさずに、玉方の応手も含めて入力します。</div>
  <div id="answers">${answers.map(fields).join("")}</div>
  <div id="feedback" role="status" class="${correct ? "good" : ""}">${feedback}</div>
  ${status}${notice}
  ${p.hints
    .slice(0, hints)
    .map((h, i) => "<aside><b>ヒント " + (i + 1) + "</b>" + h + "</aside>")
    .join("")}
  ${hints === 3 && !correct ? "<aside><b>ヒント 3</b>直前の回答で最初から合っていた手数は " + lastPrefix + " 手です。</aside>" : ""}
  <div class="actions">${correct ? button("next", "次の問題", "primary") : button("submit", lastPrefix !== null ? "再回答する" : "回答する", "primary")}</div>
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
function start(i: number) {
  index = i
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
    .filter((k) => !k.startsWith("practice"))
    .sort()
    .reverse()
  const rows = dates
    .map((d) => {
      const r = cache.get(d)!
      return `<li><span>${d.replaceAll("-", "/")}<small>第${dailyIndex(d, puzzles.length) + 1}問</small></span><span>${r.result}<small>回答 ${r.attempts}回 ・ ヒント ${r.hints}段階</small></span></li>`
    })
    .join("")
  el("modal").innerHTML = `<h2>学習記録</h2><p>今日の一問　${today}</p>
 <ul>${rows || "<li>まだ記録はありません。</li>"}</ul>
 <small>${temporary ? "この画面内だけで記録しています。" : "このブラウザに保存されます。"}自由練習は日別記録に含みません。</small>${button("today", "今日の一問へ", "primary")}`
  modal.showModal()
}
el("scene").innerHTML = landscape()
el("list").onclick = () => {
  el("modal").innerHTML =
    `<h2>問題一覧</h2>` +
    puzzles
      .map((_, i) => {
        const rec = cache.get(i === daily() ? today : "practice" + i)
        return button(
          "go" + i,
          `第 ${i + 1} 問 ${i === daily() ? "・今日" : ""} <small>${rec?.result ?? "未挑戦"}</small>`,
          i === index ? "on" : "",
        )
      })
      .join("")
  modal.showModal()
}
el("help").onclick = () => {
  el("modal").innerHTML =
    `<h2>使い方</h2><p>先手の王手、玉方の応手、詰めの一手を入力します。玉方の持ち駒は残り全部です。</p><p>同じ場所へ指すときは筋で「同」を選べます。最後の欄は「打」「成」などの指定です。盤上の駒と区別が必要な場合は「打」を選びます。</p><p>不正解でも答えは出ません。ヒントは着眼点、狙いの順で、誤答後はさらに何手目まで合っていたか確認できます。</p><p>毎日、端末の午前０時に全６問から順に出題します。最初の正解か解答閲覧でその日の記録が確定します。解き直しても上書きしません。</p>`
  modal.showModal()
}
function changeDay() {
  const day = dayKey()
  if (day === today) return false
  today = day
  start(daily())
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
  if (a === "today") return index === daily() ? modal.close() : start(daily())
  if (a.startsWith("go"))
    return Number(a.slice(2)) === index
      ? modal.close()
      : start(Number(a.slice(2)))
  if (a === "retry") return start(index)
  if (a === "next") return start((index + 1) % puzzles.length)
  if (a === "submit") {
    if (!complete(answers)) {
      feedback = "３手すべての筋・段・駒を入力してください。"
    } else {
      lastPrefix = prefixLength(puzzles[index], answers)
      correct = lastPrefix === 3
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
    update("解答閲覧")
    failed = a === "miss"
    step = 1
  }
  if (a.startsWith("step")) step = Number(a.slice(4))
  render()
})
start(index)
if (window.parent !== window) {
  document.querySelector(".brand")!.addEventListener("click", (event) => {
    event.preventDefault()
    window.parent.postMessage("close-tsume", "*")
  })
}
