import "./dismiss.ts"
// 検討のヘッダーを共有し、棋譜と練習中の回答を切り替えても保持する。
const trigger = document.querySelector<HTMLButtonElement>(".tsume-link")!
const study = document.getElementById("study")!
const menu = document.getElementById("tsume-menu")!
const practice = document.createElement("dialog")
practice.className = "practice"
practice.setAttribute("aria-label", "詰め将棋")
let frame: HTMLIFrameElement | undefined
document.body.append(practice)

function toggleMenu(show: boolean) {
  menu.hidden = !show
  trigger.setAttribute("aria-expanded", String(show))
}
function openPractice(depth: 3 | 5) {
  toggleMenu(false)
  if (frame) {
    frame.contentWindow?.postMessage("show-archive", "*")
    frame.hidden = true
  }
  // 手数を切り替えても、入力途中の回答とランダム出題の残りを保持する。
  frame =
    practice.querySelector<HTMLIFrameElement>(
      `iframe[data-depth="${depth}"]`,
    ) ?? undefined
  if (!frame) {
    frame = document.createElement("iframe")
    frame.dataset.depth = String(depth)
    frame.title = depth + "手詰"
    frame.src = "./tsume/?tsume=" + depth
    practice.append(frame)
  }
  frame.hidden = false
  if (!practice.open) practice.show()
  study.classList.remove("selected")
  trigger.classList.add("selected")
  frame.focus()
}
function returnToStudy() {
  if (practice.open) frame?.contentWindow?.postMessage("show-archive", "*")
  practice.close()
  study.classList.add("selected")
  trigger.classList.remove("selected")
}
trigger.onclick = () => toggleMenu(!!menu.hidden)
document.getElementById("three-moves")!.onclick = () => openPractice(3)
document.getElementById("five-moves")!.onclick = () => openPractice(5)
document.addEventListener("click", (event) => {
  if (!(event.target as Element).closest(".tsume-picker")) toggleMenu(false)
})
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return
  if (!menu.hidden) {
    toggleMenu(false)
    trigger.focus()
  } else if (practice.open) returnToStudy()
})
study.onclick = returnToStudy
document.getElementById("open")!.addEventListener("click", returnToStudy)
window.addEventListener("blur", () => toggleMenu(false))
window.addEventListener("message", (event) => {
  if (event.source !== frame?.contentWindow) return
  if (event.data === "close-tsume") returnToStudy()
  if (event.data === "dismiss-menu") toggleMenu(false)
})
const depth = new URLSearchParams(location.search).get("tsume")
if (depth === "3" || depth === "5") openPractice(depth === "3" ? 3 : 5)
document.addEventListener("pointerdown", () => {
  if (practice.open) frame?.contentWindow?.postMessage("dismiss-dialog", "*")
})
