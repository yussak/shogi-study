import { exportKIF, Position, Record } from "tsshogi"
import { $ } from "./dom.ts"

type Snapshot = { sfen: string; side: string }
type Saved = Snapshot & { name: string; date: string }
const key = "shogi-study:positions:v1"

function read(): Saved[] {
  const items = JSON.parse(localStorage.getItem(key) ?? "[]")
  if (!Array.isArray(items)) throw Error()
  return items
}

export function positionKif(sfen: string) {
  const position = Position.newBySFEN(sfen)
  if (!position) throw Error("局面を復元できません。")
  return exportKIF(new Record(position))
}

export function setupPositions(
  snapshot: () => Snapshot,
  start: (kif: string, side: string) => Promise<boolean | undefined>,
) {
  const dialog = $("save-dialog")
  const input = $("position-name")
  $("save-position").onclick = () => {
    const position = snapshot()
    input.value = ""
    $("save-error").textContent = ""
    dialog.showModal()
    input.focus()
    $("save-form").onsubmit = (event) => {
      event.preventDefault()
      const name = input.value.trim()
      if (!name) {
        $("save-error").textContent = "局面の名前を入力してください。"
        return
      }
      try {
        const entry = { name, ...position, date: new Date().toLocaleString("ja-JP") }
        localStorage.setItem(key, JSON.stringify([entry, ...read()]))
        dialog.close()
        $("position-message").textContent = "「" + name + "」をこのブラウザに保存しました。"
      } catch {
        $("save-error").textContent = "このブラウザに保存できません。"
      }
    }
  }
  $("cancel-save").onclick = () => dialog.close()
  $("saved").onclick = () => {
    const list = $("positions")
    list.replaceChildren()
    try {
      for (const entry of read()) {
        const button = document.createElement("button")
        const detail = document.createElement("small")
        detail.textContent = (entry.side === "w" ? "後手" : "先手") + " ・ " + entry.date
        button.append(entry.name, detail)
        button.onclick = async () => {
          try {
            const kif = positionKif(entry.sfen)
            $("library").close()
            await start(kif, entry.side)
          } catch {
            list.textContent = "局面を復元できません。"
          }
        }
        list.append(button)
      }
      if (!list.childElementCount)
        list.textContent = "検討や終盤道場で「局面を保存」を押すと、ここから開けます。"
    } catch {
      list.textContent = "保存した局面を読み込めません。"
    }
    $("library").showModal()
  }
}
