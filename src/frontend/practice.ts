import "./dismiss.ts"
// 検討のヘッダーを共有し、棋譜と練習中の回答を切り替えても保持する。
const trigger = document.querySelector<HTMLButtonElement>(".tsume-link")!
const study = document.getElementById("study")!
const menu = document.getElementById("tsume-menu")!
const practice = document.createElement("dialog")
practice.className = "practice"
practice.setAttribute("aria-label", "詰め将棋")
const frame = document.createElement("iframe")
frame.title = "詰め将棋"
practice.append(frame)
document.body.append(practice)

function toggleMenu(show: boolean) {
  menu.hidden = !show
  trigger.setAttribute("aria-expanded", String(show))
}
function openPractice() {
  toggleMenu(false)
  if (!frame.src && !frame.srcdoc) frame.src = "./tsume/"
  if (!practice.open) practice.show()
  else frame.contentWindow?.postMessage("show-archive", "*")
  study.classList.remove("selected")
  trigger.classList.add("selected")
  frame.focus()
}
function returnToStudy() {
  if (practice.open) frame.contentWindow?.postMessage("show-archive", "*")
  practice.close()
  study.classList.add("selected")
  trigger.classList.remove("selected")
}
trigger.onclick = () => toggleMenu(!!menu.hidden)
document.getElementById("three-moves")!.onclick = openPractice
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
  if (event.source !== frame.contentWindow) return
  if (event.data === "close-tsume") returnToStudy()
  if (event.data === "dismiss-menu") toggleMenu(false)
})
if (new URLSearchParams(location.search).get("tsume") === "3") openPractice()
document.addEventListener("pointerdown", () => {
  if (practice.open) frame.contentWindow?.postMessage("dismiss-dialog", "*")
})
