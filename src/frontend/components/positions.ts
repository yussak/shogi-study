import { exportKIF, Position, Record } from "tsshogi"
import { $ } from "./dom.ts"
import { library, migratePositions, pendingCount, removePosition, savePosition, type Snapshot } from "../services/positions.ts"

function positionKif(sfen: string) {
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
    let id = crypto.randomUUID()
    input.oninput = () => { id = crypto.randomUUID() }
    $("save-form").onsubmit = async event => {
      event.preventDefault()
      const name = input.value.trim()
      if (!name) {
        $("save-error").textContent = "局面の名前を入力してください。"
        return
      }
      const submit = dialog.querySelector<HTMLButtonElement>(".primary")!
      submit.disabled = input.disabled = true
      $("cancel-save").setAttribute("disabled", "")
      dialog.oncancel = event => event.preventDefault()
      try {
        const remote = await savePosition({ id, name, ...position, date: new Date().toLocaleString("ja-JP") })
        dialog.close()
        $("position-message").textContent = "「" + name + "」を" + (remote ? "開発用DB" : "このブラウザ") + "に保存しました。"
      } catch {
        $("save-error").textContent = "保存を確認できません。もう一度保存してください。"
      } finally {
        submit.disabled = input.disabled = false
        $("cancel-save").removeAttribute("disabled")
        dialog.oncancel = null
      }
    }
  }
  $("cancel-save").onclick = () => dialog.close()
  const list = $("positions")
  const status = $("positions-status")
  async function refresh() {
    list.replaceChildren()
    status.textContent = "読み込み中…"
    try {
      const { items, remote } = await library()
      status.textContent = remote ? "開発用DB（共通ユーザー）" : "このブラウザ"
      if (remote) {
        try {
          const count = pendingCount()
          if (count) {
            const migrate = document.createElement("button")
            migrate.textContent = "ブラウザ内の" + count + "件をDBへ移行"
            migrate.onclick = async () => {
              if (!confirm("開発用の共通ユーザーに局面を移します。保存を確認した局面はこのブラウザから削除します。よろしいですか？")) return
              migrate.disabled = true
              try {
                await migratePositions()
                await refresh()
              } catch {
                await refresh()
                status.textContent = "移行を完了できません。未確認の局面はブラウザに残っています。再試行してください。"
              }
            }
            list.append(migrate)
          }
        } catch {
          status.textContent += " ・ ブラウザ内の局面を確認できません。"
        }
      }
      for (const entry of items) {
        const row = document.createElement("div")
        row.className = "row"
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
            status.textContent = "局面を復元できません。"
          }
        }
        const remove = document.createElement("button")
        remove.textContent = "削除"
        remove.setAttribute("aria-label", entry.name + "を削除")
        remove.onclick = async () => {
          if (!confirm("「" + entry.name + "」を削除しますか？")) return
          remove.disabled = true
          try {
            await removePosition(entry.id, remote)
            await refresh()
          } catch {
            status.textContent = "削除を確認できません。再試行してください。"
            remove.disabled = false
          }
        }
        row.append(button, remove)
        list.append(row)
      }
      if (!items.length) list.append("検討画面で「局面を保存」を押すと、ここから開けます。")
    } catch {
      status.textContent = "保存した局面を読み込めません。もう一度開いてください。"
    }
  }
  $("saved").onclick = () => {
    $("library").showModal()
    void refresh()
  }
}
