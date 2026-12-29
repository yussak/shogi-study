// 検討中の局面と読み込んだ棋譜を保持したまま練習する。
const link = document.querySelector<HTMLAnchorElement>(".tsume-link")!
const practice = document.createElement("dialog")
practice.className = "practice"
const frame = document.createElement("iframe")
frame.title = "詰め将棋"
practice.append(frame)
document.body.append(practice)
link.addEventListener("click", (event) => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  if (!frame.src && !frame.srcdoc) frame.src = link.href
  practice.showModal()
})
window.addEventListener("message", (event) => {
  if (event.source === frame.contentWindow && event.data === "close-tsume")
    practice.close()
})
