import "./dismiss.ts"
import { $ } from "./components/dom.ts"

const titles = {
  home: "将棋研究室",
  choose: "検討する",
  study: "検討",
  edit: "盤面編集",
  import: "棋譜読み込み",
  dojo: "終盤道場",
  tsume: "詰め将棋",
  one: "1手詰",
  archive: "3手詰",
  five: "5手詰",
}
type View = keyof typeof titles

const books = [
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
  return view && Object.hasOwn(titles, view) ? (view as View) : "home"
}

export function forDojo() {
  return route() === "dojo" || new URLSearchParams(location.search).get("purpose") === "dojo"
}

export function setupNavigation(
  openEditor: () => void,
  beginStudy: () => void,
  canResume: (dojo: boolean) => boolean,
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
    const dojo = forDojo()
    const choosing = view === "choose" || view === "dojo"
    $("selection").hidden = view !== "tsume" && !choosing
    $("selection-title").textContent = titles[view]
    $("tsume-menu").hidden = view !== "tsume"
    $("sources").hidden = !choosing
    $("endgame").hidden = !dojo
    $("initial").hidden = dojo
    $("resume").hidden = !canResume(dojo)
    $("source-error").textContent = ""
    $("startScan").textContent = dojo ? "この局面から練習開始" : "この局面で検討"
    $("load").textContent = dojo ? "練習する局面を選ぶ" : "読み込む"
    if (!choosing) $("library").close()
    if (view !== "study") $("save-dialog").close()
    if (view !== "edit") $("scan").close()
    if (view !== "import") $("modal").close()
    const depth = bookDepth(view)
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
          : "?view=" + view +
            ((view === "import" || view === "edit") && forDojo() ? "&purpose=dojo" : "")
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
      back(button.closest("dialog") ? (forDojo() ? "dojo" : "choose") : "home")
  for (const [id, view] of [
    ["scan", "edit"],
    ["modal", "import"],
  ] as const) {
    const dialog = $(id)
    dialog.onclose = () => {
      if (route() === view && !dialog.open) back(forDojo() ? "dojo" : "choose")
    }
  }
  window.addEventListener("popstate", render)
  window.addEventListener("message", (event) => {
    if (!frame || event.source !== frame.contentWindow || !practice.open) return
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
