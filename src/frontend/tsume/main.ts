import { Position, formatMove } from "tsshogi"
import { puzzles } from "../../shared/tsume.ts"
import { names } from "../components/board.ts"
import { landscape } from "./landscape.ts"

const el = (id: string) => document.getElementById(id)!
const modal = document.querySelector("dialog")!
const ratings = [
  "最後まで読めた",
  "初手が浮かばなかった",
  "応手・詰めを見落とした",
]
const records = new Map<number, { rating: number; hints: number }>()
const used = puzzles.map(() => 0)
let index = 0
let step = -1
let failed = false
const bulb =
  '<svg viewBox="0 0 24 24"><path d="M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9ZM10 21h4"/></svg>'
const button = (id: string, label: string, cls = "") =>
  `<button class="${cls}" data-action="${id}">${label}</button>`
const piece = (code: string) =>
  `<span class="piece ${code === code.toLowerCase() ? "away" : ""} ${code.startsWith("+") ? "red" : ""}"><i>${names[code.toUpperCase()]}</i></span>`
function diagram(sfen: string, dest: string) {
  const [board, , hand] = sfen.split(" ")
  const cells = board
    .split("/")
    .flatMap((rank, y) =>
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
  el("progress").innerHTML =
    `<span>第 ${index + 1} 問 <small> / 全 ${puzzles.length} 問</small></span><div>${puzzles.map((_, i) => '<i class="' + (i === index ? "now" : records.has(i) ? "done" : "") + '"></i>').join("")}</div>`
  el("scene").hidden = step >= 0
  el("lesson").classList.toggle("review", step >= 0)
  const hints = used[index]
  if (step < 0) {
    el("content").innerHTML = `<h1>３手詰<span>先手番</span></h1>
      <p>駒を動かさずに、玉方の応手と<br>最後の一手まで読んでみましょう。</p>
      ${p.hints
        .slice(0, hints)
        .map((h, i) => "<aside><b>ヒント " + (i + 1) + "</b>" + h + "</aside>")
        .join("")}
      <div class="actions">${hints < 2 ? button("hint", bulb + (hints ? "次のヒント" : "ヒント")) : ""}${button("show", "解答を見る", "primary")}</div>`
  } else {
    const rec = records.get(index)
    el("content").innerHTML = `<h2>${p.theme}</h2>
      <div class="tabs">${button("show", "正解手順", failed ? "" : "on")}${button("miss", "失敗例", failed ? "on" : "")}</div>
      <div class="steps">${["初形", ...notation].map((n, i) => button("step" + i, n, i === step ? "on" : "")).join("")}</div>
      <p>${failed ? p.fail : p.why}</p>
      <h3>どこまで読めましたか？ <small>${hints ? "ヒント " + hints + " 回" : "ヒントなし"}</small></h3>
      <div class="ratings">${ratings.map((r, i) => button("rate" + i, r, rec?.rating === i ? "on" : "")).join("")}</div>
      <div class="actions">${button("retry", "もう一度")}${button("next", records.size === puzzles.length ? "結果を見る" : "次の問題", "primary")}</div>`
  }
}
function start(i: number) {
  index = i
  step = -1
  failed = false
  modal.close()
  render()
  window.scrollTo(0, 0)
}
function list(summary = false) {
  el("modal").innerHTML =
    `<h2>${summary ? "練習結果" : "問題一覧"}</h2>
  <p>振り返り済み　${records.size} / ${puzzles.length} 問</p>` +
    puzzles
      .map((_, i) => {
        const rec = records.get(i)
        return button(
          "go" + i,
          `第 ${i + 1} 問 <small>${rec ? ratings[rec.rating] + (rec.hints ? "（ヒントあり）" : "") : "未評価"}</small>`,
          i === index ? "on" : "",
        )
      })
      .join("") +
    (summary ? button("reset", "最初から練習する", "primary") : "")
  modal.showModal()
}
el("scene").innerHTML = landscape()
el("list").onclick = () => list()
el("help").onclick = () => {
  el("modal").innerHTML =
    `<h2>使い方</h2><p>９×９の盤面で先手が攻めます。玉方の持ち駒は残り全部です。</p><p>先手の王手、玉方の応手、詰めの一手を頭の中で考えます。迷ったら２段階のヒントを使えます。</p><p>「解答を見る」で初手を表示します。手順の各ボタンで局面を確認し、失敗例と比べてください。</p><p>自己評価とヒントの使用状況は、このページを開いている間だけ記録します。</p>`
  modal.showModal()
}
document.addEventListener("click", (event) => {
  const a = (event.target as Element).closest("button")?.dataset.action
  if (!a) return
  const n = Number(a.at(-1))
  if (a === "hint") used[index]++
  if (a === "show" || a === "miss") {
    failed = a === "miss"
    step = 1
  }
  if (a.startsWith("step")) step = n
  if (a.startsWith("rate"))
    records.set(index, { rating: n, hints: used[index] })
  if (a.startsWith("go")) return start(n)
  if (a === "retry") return start(index)
  if (a === "reset") {
    records.clear()
    used.fill(0)
    return start(0)
  }
  if (a === "next") {
    if (records.size === puzzles.length) return list(true)
    for (let i = 1; i <= puzzles.length; i++) {
      const target = (index + i) % puzzles.length
      if (!records.has(target)) return start(target)
    }
  }
  render()
})
render()

if (window.parent !== window) {
  document.querySelector(".brand")!.addEventListener("click", (event) => {
    event.preventDefault()
    window.parent.postMessage("close-tsume", "*")
  })
}
