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
  five: "5手詰",
}
type View = keyof typeof titles

function route() {
  const params = new URLSearchParams(location.search)
  if (params.get("tsume") === "5") return "five"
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
  let frame: HTMLIFrameElement | null = null
  document.body.append(practice)

  function showProblem() {
    const problem = new URLSearchParams(location.search).get("problem")
    frame?.contentWindow?.postMessage({ type: "show", problem }, "*")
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
    if (view !== "archive" && view !== "five") practice.close()
    window.scrollTo(0, 0)
    if (view === "study") beginStudy()
    if (view === "edit" && !$("scan").open) openEditor()
    if (view === "import" && !$("modal").open) {
      $("debugExamples").open = false
      $("err").textContent = ""
      $("modal").showModal()
      $("input").focus()
    }
    if (view === "archive" || view === "five") {
      const depth = view === "five" ? "5" : "3"
      if (frame && frame.dataset.depth !== depth) {
        frame.contentWindow?.postMessage({ type: "show", problem: null }, "*")
        frame.hidden = true
      }
      frame = practice.querySelector<HTMLIFrameElement>(
        `iframe[data-depth="${depth}"]`,
      )
      if (!practice.open) practice.show()
      if (!frame) {
        frame = document.createElement("iframe")
        frame.title = titles[view]
        frame.dataset.depth = depth
        frame.src = "./tsume/?tsume=" + depth
        practice.append(frame)
      } else {
        frame.hidden = false
        showProblem()
      }
    }
  }

  function navigate(view: View, replace = false) {
    const url =
      view === "home"
        ? location.pathname
        : view === "archive"
          ? "?tsume=3"
          : view === "five"
            ? "?tsume=5"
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
    if (!frame || event.source !== frame.contentWindow || !practice.open) return
    if (event.data === "ready") showProblem()
    if (event.data === "back") back("tsume")
    const archive = frame.dataset.depth === "5" ? "five" : "archive"
    if (event.data === "list") back(archive)
    if (event.data?.type === "problem" && Number.isInteger(event.data.number)) {
      const url =
        "?tsume=" + frame.dataset.depth + "&problem=" + event.data.number
      if (location.search.includes("problem="))
        history.replaceState(history.state, "", url)
      else history.pushState({ from: archive }, "", url)
    }
  })
  render()
  return () => navigate("study", true)
}
