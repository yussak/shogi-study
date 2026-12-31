import type { createTimer } from "./timer.ts"

export const homeButton = '<button data-home>ホーム</button>'

export function home() {
  window.parent.postMessage("home", "*")
}

export function confirmExit(
  timer: ReturnType<typeof createTimer>,
  leave: () => void,
) {
  timer.stop()
  const dialog = document.createElement("dialog")
  dialog.id = "confirmAbort"
  dialog.setAttribute("aria-labelledby", "abortTitle")
  dialog.innerHTML = `
    <h2 id="abortTitle">${leave === home ? "中止してホームに戻りますか？" : "挑戦を中止しますか？"}</h2>
    <p>中止すると今回の記録は残りません。</p>
    <form method="dialog" class="actions">
      <button value="continue" class="primary" autofocus>続ける</button>
      <button value="abort">中止する</button>
    </form>`
  document.body.append(dialog)
  dialog.onclose = () => {
    dialog.remove()
    if (dialog.returnValue === "abort") leave()
    else timer.resume()
  }
  dialog.showModal()
}
