import "./dismiss.ts"
import { $ } from "./components/dom.ts"

const titles = {
  home: "将棋研究室",
  choose: "検討する",
  study: "検討",
  edit: "盤面編集",
  import: "棋譜読み込み",
  tsume: "詰め将棋",
  random: "ランダム",
  attack: "タイムアタック",
  one: "1手詰め",
  archive: "3手詰め",
  five: "5手詰め",
}
type View = keyof typeof titles

const books = [
  { view: "attack", depth: "attack" },
  { view: "random", depth: "random" },
  { view: "one", depth: "1" },
  { view: "archive", depth: "3" },
  { view: "five", depth: "5" },
] as const

function bookDepth(view: View) {
  return books.find((book) => book.view === view)?.depth
}

function route() {
  const params = new URLSearchParams(location.search)
  const book = books.find(({ depth }) => depth === params.get("tsume"))
  if (book) return book.view
  if (params.has("example") || params.get("mode") === "dojo") return "study"
  const view = params.get("view")
  if (view === "dojo") return "choose"
  return view && Object.hasOwn(titles, view) ? (view as View) : "home"
}

export function setupNavigation(
  openEditor: () => void,
  beginStudy: () => void,
  canResume: () => boolean,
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
    const choosing = view === "choose"
    $("selection").hidden = view !== "tsume" && !choosing
    $("selection-title").textContent = titles[view]
    $("tsume-menu").hidden = view !== "tsume"
    $("sources").hidden = !choosing
    if (choosing) $("resume").hidden = !canResume()
    $("source-error").textContent = ""
    if (!choosing) $("library").close()
    if (view !== "study") $("save-dialog").close()
    if (view !== "edit") $("scan").close()
    if (view !== "import") $("modal").close()
    const depth = bookDepth(view)
    if (frame?.dataset.depth === "attack" && depth !== "attack") {
      frame.remove()
      frame = null
    }
    if (frame?.dataset.depth === "random" && depth !== "random") {
      frame.contentWindow?.postMessage({ type: "stop" }, "*")
    }
    if (!depth) practice.close()
    window.scrollTo(0, 0)
    if (view === "study") beginStudy()
    if (view === "edit" && !$("scan").open) openEditor()
    if (view === "import" && !$("modal").open) {
      $("debugExamples").open = false
      $("err").textContent = ""
      $("modal").showModal()
      $("input").focus()
    }
    if (depth) {
      if (frame && frame.dataset.depth !== depth) {
        if (frame.dataset.depth !== "random")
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
    const depth = bookDepth(view)
    const url =
      view === "home"
        ? location.pathname
        : depth
          ? "?tsume=" + depth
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
    button.onclick = () =>
      back(button.closest("dialog") ? "choose" : "home")
  for (const [id, view] of [
    ["scan", "edit"],
    ["modal", "import"],
  ] as const) {
    const dialog = $(id)
    dialog.onclose = () => {
      if (route() === view && !dialog.open) back("choose")
    }
  }
  window.addEventListener("popstate", render)
  window.addEventListener("message", (event) => {
    if (!frame || event.source !== frame.contentWindow || !practice.open) return
    if (event.data === "home") {
      frame.remove()
      frame = null
      navigate("home")
      return
    }
    if (event.data === "ready") showProblem()
    if (event.data === "back") back("tsume")
    const depth = frame.dataset.depth
    const archive = books.find((book) => book.depth === depth)?.view
    if (!archive) return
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
  return () => navigate("study", route() === "edit" || route() === "import")
}
