import { $, pieceFace, span } from "./dom.ts"
export const names: Record<string, string> = {
  P: "歩",
  L: "香",
  N: "桂",
  S: "銀",
  G: "金",
  B: "角",
  R: "飛",
  K: "玉",
  "+P": "と",
  "+L": "杏",
  "+N": "圭",
  "+S": "全",
  "+B": "馬",
  "+R": "龍",
}
const promotionNames: Record<string, string[]> = {
  P: ["歩兵", "と金"],
  L: ["香車", "成香"],
  N: ["桂馬", "成桂"],
  S: ["銀将", "成銀"],
  B: ["角行", "龍馬"],
  R: ["飛車", "龍王"],
}
export function positionName(square: string) {
  return (
    "０１２３４５６７８９"[Number(square[0])] +
    "一二三四五六七八九"["abcdefghi".indexOf(square[1])]
  )
}
export function promote(piece: string, done: (plus: string) => void) {
  const dialog = $("promotion")
  const [plain, promoted] = promotionNames[piece]
  $("plainPiece").textContent = plain
  $("promotedPiece").textContent = promoted
  dialog.returnValue = "cancel"
  dialog.onclose = () => {
    if (dialog.returnValue !== "cancel")
      done(dialog.returnValue === "+" ? "+" : "")
  }
  dialog.showModal()
}
export function makeCell(piece: string, flipped = false) {
  const cell = document.createElement("button")
  cell.className = "cell"
  if (piece && piece !== ".") {
    cell.dataset.piece = piece.toUpperCase()
    cell.append(pieceFace(names[cell.dataset.piece]))
    cell.classList.toggle("away", (piece === piece.toLowerCase()) !== flipped)
    cell.classList.toggle("promoted", piece.startsWith("+"))
  }
  return cell
}
export function drawBoard(
  current: string,
  reverse: boolean,
  lastMove: string,
  source: string,
  legal: string[],
  select: (from: string) => void,
  play: (move: string) => void,
) {
  const ordered = <T>(a: T[]) => (reverse ? a.reverse() : a)
  function highlight() {
    const targets = new Set(
      legal
        .filter((m) => m.startsWith(source))
        .map((m) => m.slice(source.length, source.length + 2)),
    )
    for (const button of $("surface").querySelectorAll("button")) {
      button.classList.toggle(
        "chosen",
        !!source && button.dataset.from === source,
      )
      button.classList.toggle(
        "valid",
        !!source && targets.has(button.dataset.square ?? ""),
      )
    }
  }
  function choose(from?: string, to?: string) {
    if (source && to) {
      const moves = legal.filter((m) => m.startsWith(source + to))
      if (moves.length === 1) return play(moves[0])
      if (moves.length === 2) {
        const piece =
          $("board").querySelector<HTMLElement>(".chosen")!.dataset.piece!
        promote(piece, (plus) => play(source + to + plus))
        return
      }
    }
    source =
      from && from !== source && legal.some((m) => m.startsWith(from))
        ? from
        : ""
    select(source)
    highlight()
  }
  const [diagram, side, hand] = current.split(" ")
  $("turn").textContent = (side === "w") === reverse ? "自分の番" : "相手の番"
  for (const white of [false, true]) {
    const h = $(white === reverse ? "near" : "far")
    const b = h.querySelector("b")!
    b.style.visibility = "visible"
    b.textContent = white ? "△後手" : "▲先手"
    const pieces = Array.from(hand.matchAll(/(\d*)([a-z])/gi))
      .filter((m) => (m[2] === m[2].toLowerCase()) === white)
      .map((m) => {
        const piece = document.createElement("button")
        const name = names[m[2].toUpperCase()]
        piece.append(pieceFace(name))
        if (m[1]) {
          const count = document.createElement("small")
          count.textContent = m[1]
          piece.append(count)
        }
        piece.dataset.piece = m[2].toUpperCase()
        const prefix = white === (side === "w") ? "" : "!"
        piece.dataset.from = prefix + piece.dataset.piece + "*"
        piece.onclick = () => choose(piece.dataset.from)
        piece.setAttribute(
          "aria-label",
          (white ? "後手" : "先手") +
            "の持ち駒の" +
            name +
            (m[1] ? m[1] + "枚" : ""),
        )
        return piece
      })
    h.querySelector(".tray")!.replaceChildren(...pieces)
  }
  $("files").replaceChildren(...ordered([..."９８７６５４３２１"]).map(span))
  $("ranks").replaceChildren(...ordered([..."一二三四五六七八九"]).map(span))
  const from = lastMove.replace(/^!/, "").slice(0, 2)
  const cells = diagram
    .replaceAll("/", "")
    .replace(/[1-9]/g, (n) => ".".repeat(+n))
    .match(/\+?./g)!
    .map((piece, i) => {
      const cell = makeCell(piece, reverse)
      cell.dataset.square = String(9 - (i % 9)) + "abcdefghi"[Math.floor(i / 9)]
      if (cell.dataset.square === from) cell.classList.add("last-from")
      const other =
        piece !== "." && (piece === piece.toLowerCase()) !== (side === "w")
      cell.dataset.from = (other ? "!" : "") + cell.dataset.square
      cell.setAttribute(
        "aria-label",
        positionName(cell.dataset.square) + cell.textContent,
      )
      cell.onclick = () => choose(cell.dataset.from, cell.dataset.square)
      return cell
    })
  $("board").replaceChildren(...ordered(cells))
  highlight()
}
