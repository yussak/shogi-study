import { Color, Position, Square, formatMove } from "tsshogi"
import { createTimer } from "./timer.ts"
import { diagram } from "./diagram.ts"
import {
  loadRuns,
  saveRun,
  stats,
  type Attempt,
  type Depth,
  type Mode,
  type Run,
} from "./attackRecords.ts"

type Puzzle = { sfen: string; line: readonly string[]; why: string }
type Question = Pick<Attempt, "depth" | "index">
const modes = [1, 3, 5, "mix"] as const
const label = (mode: Mode) =>
  mode === "mix" ? "全手数ミックス" : mode + "手詰め"
const el = (id: string) => document.getElementById(id)!
const limit = 180000

export function timeAttack(books: Record<Depth, readonly Puzzle[]>) {
  document.body.classList.add("attack")
  const catalog = el("catalog")
  const game = el("puzzle")
  const modal = document.querySelector("dialog")!
  const runs = loadRuns()
  let run: Run
  let pool: Question[] = []
  let current: Question
  let position: Position
  let ply = 0
  let source = ""
  let since = 0
  const timer = createTimer(tick, 100)
  let unsaved: Run | undefined
  const puzzle = ({ depth, index }: Question) => books[depth][index]
  const best = (mode: Mode) =>
    runs.reduce(
      (max, r) => (r.mode === mode ? Math.max(max, stats(r).score) : max),
      0,
    )

  function menu() {
    game.hidden = true
    catalog.hidden = false
    catalog.innerHTML = `
      <div class="heading"><button id="exit">戻る</button><h1>タイムアタック</h1><b>3分</b></div>
      <p>盤上で駒を動かして、3分間で何問詰ませられるか挑戦。玉方は自動で応じます。</p>
      ${modes
        .map(
          (mode) => `<button class="course"><strong>${label(mode)}</strong>
        <small>自己ベスト　${best(mode)}問</small> ›</button>`,
        )
        .join("")}
      <p>ミックスでは詰みまでの手数を隠します。</p>
      <h2>挑戦履歴</h2>${runs.length ? "" : "まだ記録はありません"}
      ${runs.map((r) => `<button class="history">${new Date(r.date).toLocaleString("ja-JP")}　${label(r.mode)}　${stats(r).score}問 ›</button>`).join("")}`
    el("exit").onclick = () => window.parent.postMessage("back", "*")
    catalog
      .querySelectorAll<HTMLButtonElement>(".course")
      .forEach((button, i) => (button.onclick = () => start(modes[i])))
    catalog
      .querySelectorAll<HTMLButtonElement>(".history")
      .forEach((button, i) => (button.onclick = () => results(runs[i])))
    window.scrollTo(0, 0)
  }

  const confirmation = document.createElement("dialog")
  confirmation.id = "confirmAbort"
  confirmation.setAttribute("aria-labelledby", "abortTitle")
  confirmation.innerHTML = `
    <h2 id="abortTitle">挑戦を中止しますか？</h2>
    <p>中止すると今回の記録は残りません。</p>
    <form method="dialog" class="actions">
      <button value="continue" class="primary" autofocus>続ける</button>
      <button value="abort">中止する</button>
    </form>`
  document.body.append(confirmation)
  confirmation.onclose = () => {
    if (confirmation.returnValue === "abort") {
      stop()
      menu()
    } else {
      timer.resume()
    }
  }

  function start(mode: Mode) {
    run = { mode, date: Date.now(), attempts: [] }
    pool = []
    catalog.hidden = true
    game.hidden = false
    game.classList.add("playing")
    el("list").textContent = "中止"
    el("list").onclick = () => {
      if (!tick()) return
      timer.stop()
      confirmation.returnValue = ""
      confirmation.showModal()
    }
    el("title").textContent = label(mode)
    el("timing").innerHTML =
      '<progress max="180000"></progress><strong id="remaining"></strong>'
    el("content").innerHTML =
      '<div class="heading"><b id="notice" role="status"></b><button id="skip">スキップ</button></div>'
    el("skip").onclick = () => record("スキップ")
    window.scrollTo(0, 0)
    timer.start()
    next("駒を選んでください")
    tick()
  }

  function next(message: string) {
    if (!pool.length) {
      for (const depth of [1, 3, 5] as const) {
        if (run.mode === "mix" || run.mode === depth)
          books[depth].forEach((_, index) => pool.push({ depth, index }))
      }
    }
    current = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]
    position = Position.newBySFEN(puzzle(current).sfen)!
    ply = 0
    source = ""
    diagram(position, "")
    el("notice").textContent = message
    el("problemNumber").textContent = stats(run).score + "問正解"
    since = timer.elapsed()
  }

  function stop() {
    timer.stop()
    modal.close()
    game.classList.remove("playing")
  }

  function tick() {
    if (!game.classList.contains("playing")) return false
    const left = limit - timer.elapsed()
    if (left <= 0) {
      run.attempts.push({
        ...current,
        result: "時間切れ",
        ms: Math.max(0, limit - since),
      })
      stop()
      if (!saveRun(run)) unsaved = run
      runs.unshift(run)
      results(run)
      return false
    }
    const seconds = Math.ceil(left / 1000)
    el("remaining").textContent =
      Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0")
    el("remaining").classList.toggle("urgent", seconds <= 10)
    document.querySelector("progress")!.value = left
    return true
  }

  function record(result: Attempt["result"]) {
    if (!tick()) return
    run.attempts.push({ ...current, result, ms: timer.elapsed() - since })
    next(
      result === "正解" ? "○ 正解" : result === "不正解" ? "× 不正解" : result,
    )
  }

  function play(usi: string) {
    if (!tick()) return
    const { line } = puzzle(current)
    if (usi !== line[ply]) return record("不正解")
    position.doMove(position.createMoveByUSI(usi)!)
    if (++ply === line.length) return record("正解")
    const reply = line[ply++]
    position.doMove(position.createMoveByUSI(reply)!)
    source = ""
    diagram(position, reply.slice(2, 4))
    el("notice").textContent = "次の一手を指してください"
  }

  el("diagram").onclick = (event) => {
    if (!tick()) return
    const cell = (event.target as Element).closest<HTMLElement>(
      "[data-square], #hand [data-from]",
    )
    if (!cell) return
    const square = cell.dataset.square
    if (
      !square ||
      position.board.at(Square.newByUSI(square)!)?.color === Color.BLACK
    ) {
      const from = square ?? cell.dataset.from!
      source = source === from ? "" : from
      game.querySelector(".selected")?.classList.remove("selected")
      if (source) cell.classList.add("selected")
      return
    }
    if (!source) return
    const usi = source + square
    const valid = (code: string) => {
      const move = position.createMoveByUSI(code)
      return move && position.isValidMove(move)
    }
    const plain = valid(usi)
    const promote = !source.endsWith("*") && valid(usi + "+")
    if (!plain && !promote) {
      el("notice").textContent = "そこには指せません"
      return
    }
    if (!plain || !promote) return play(plain ? usi : usi + "+")
    el("modal").innerHTML =
      '<h2>成りますか？</h2><div class="actions"><button id="plus" class="primary">成る</button><button id="plain">成らない</button></div>'
    el("plus").onclick = () => {
      modal.close()
      play(usi + "+")
    }
    el("plain").onclick = () => {
      modal.close()
      play(usi)
    }
    modal.showModal()
  }

  function results(r: Run) {
    game.hidden = true
    catalog.hidden = false
    const { score, accuracy, average } = stats(r)
    const ordered = [...r.attempts].sort(
      (a, b) =>
        Number(a.result === "正解") - Number(b.result === "正解") ||
        b.ms - a.ms,
    )
    catalog.innerHTML = `
      <div class="heading"><button id="menu">一覧へ</button><h1>${label(r.mode)}・3分</h1></div>
      <div class="score"><strong>${score}問正解</strong>　自己ベスト ${best(r.mode)}問
      <p>正答率 ${accuracy}　正解時の平均 ${average}</p></div>
      <small>正答率はスキップと時間切れを除いて集計</small>
      ${unsaved === r ? "<p>記録を保存できませんでした。</p>" : ""}
      <button class="primary" id="again">もう一度挑戦</button>
      <h2>復習</h2><small>未正解の問題、時間がかかった正解の順に表示</small>
      ${ordered.map((a) => `<button class="history">${a.result}　${a.depth}手詰め 第${a.index + 1}問　${(a.ms / 1000).toFixed(1)}秒 ›</button>`).join("")}`
    el("menu").onclick = menu
    el("again").onclick = () => start(r.mode)
    catalog
      .querySelectorAll<HTMLButtonElement>(".history")
      .forEach((button, i) => {
        button.disabled = !puzzle(ordered[i])
        button.onclick = () => review(r, ordered[i])
      })
    window.scrollTo(0, 0)
  }

  function review(r: Run, a: Attempt) {
    catalog.hidden = true
    game.hidden = false
    el("list").textContent = "結果へ"
    el("list").onclick = () => results(r)
    el("title").textContent = label(a.depth) + " 第" + (a.index + 1) + "問"
    el("problemNumber").textContent = a.result
    const { sfen, line, why } = puzzle(a)
    el("content").innerHTML =
      '<div class="actions"><button id="prev">前の手</button><button id="forward" class="primary">次の手</button></div><p></p>'
    let step = 0
    function show() {
      const pos = Position.newBySFEN(sfen)!
      let text = "初期局面"
      for (const usi of line.slice(0, step)) {
        const move = pos.createMoveByUSI(usi)!
        text = formatMove(pos, move)
        pos.doMove(move)
      }
      diagram(pos, line[step - 1]?.slice(2, 4) ?? "")
      el("timing").textContent = text
      el("prev").toggleAttribute("disabled", step === 0)
      el("forward").toggleAttribute("disabled", step === line.length)
      el("content").querySelector("p")!.textContent =
        step === line.length ? why : ""
    }
    el("prev").onclick = () => {
      step--
      show()
    }
    el("forward").onclick = () => {
      step++
      show()
    }
    show()
    window.scrollTo(0, 0)
  }
  menu()
}
