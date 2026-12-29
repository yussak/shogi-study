import "./dismiss.ts"
import { $ } from "./components/dom.ts"

const titles = {
  home: "将棋研究室",
  study: "検討",
  edit: "盤面編集",
  import: "棋譜読み込み",
  dojo: "終盤道場",
  tsume: "詰め将棋",
  archive: "3手詰",
}
type View = keyof typeof titles

function route() {
  const params = new URLSearchParams(location.search)
  if (params.get("tsume") === "3") return "archive"
  if (params.has("example") || params.get("mode") === "dojo") return "study"
  const view = params.get("view")
  return view && Object.hasOwn(titles, view) ? (view as View) : "home"
}

export function setupNavigation(
  openEditor: () => void,
  beginStudy: () => void,
) {
  const practice = document.createElement("dialog")
  practice.className = "practice"
  practice.setAttribute("aria-label", "詰め将棋")
  const frame = document.createElement("iframe")
  frame.title = "詰め将棋"
  practice.append(frame)
  document.body.append(practice)

  let requested = false
  function showProblem() {
    const problem = new URLSearchParams(location.search).get("problem")
    frame.contentWindow?.postMessage({ type: "show", problem }, "*")
  }

  function render() {
    const view = route()
    document.title =
      view === "home" ? titles.home : titles[view] + "｜将棋研究室"
    $("home").hidden = view !== "home"
    $("workspace").hidden = view !== "study"
    $("selection").hidden = view !== "tsume" && view !== "dojo"
    $("selection-title").textContent = titles[view]
    $("tsume-menu").hidden = view !== "tsume"
    $("dojo-menu").hidden = view !== "dojo"
    if (view !== "edit") $("scan").close()
    if (view !== "import") $("modal").close()
    if (view !== "archive") practice.close()
    window.scrollTo(0, 0)
    if (view === "study") beginStudy()
    if (view === "edit" && !$("scan").open) openEditor()
    if (view === "import" && !$("modal").open) {
      $("debugExamples").open = false
      $("err").textContent = ""
      $("modal").showModal()
      $("input").focus()
    }
    if (view === "archive") {
      if (!practice.open) practice.show()
      if (!requested && !frame.srcdoc) {
        requested = true
        frame.contentWindow!.location.replace(
          new URL("./tsume/", location.href).href,
        )
      } else showProblem()
    }
  }

  function navigate(view: View, replace = false) {
    const url =
      view === "home"
        ? location.pathname
        : view === "archive"
          ? "?tsume=3"
          : "?view=" + view
    if (replace) history.replaceState(history.state, "", url)
    else history.pushState({ from: route() }, "", url)
    render()
  }

  function back(view: View) {
    if (history.state?.from === view) history.back()
    else navigate(view, true)
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    "[data-view]",
  ))
    button.onclick = () => navigate(button.dataset.view as View)
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    ".home-link",
  ))
    button.onclick = () => back("home")
  for (const [id, view] of [
    ["scan", "edit"],
    ["modal", "import"],
  ] as const) {
    const dialog = $(id)
    dialog.onclose = () => {
      if (route() === view && !dialog.open) back("home")
    }
  }
  window.addEventListener("popstate", render)
  window.addEventListener("message", (event) => {
    if (event.source !== frame.contentWindow || !practice.open) return
    if (event.data === "ready") showProblem()
    if (event.data === "back") back("tsume")
    if (event.data === "list") back("archive")
    if (event.data?.type === "problem" && Number.isInteger(event.data.number)) {
      const url = "?tsume=3&problem=" + event.data.number
      if (location.search.includes("problem="))
        history.replaceState(history.state, "", url)
      else history.pushState({ from: "archive" }, "", url)
    }
  })
  render()
  return () => navigate("study", true)
}
