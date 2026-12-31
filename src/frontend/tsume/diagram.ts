import { Color, Position, pieceTypeToSFEN } from "tsshogi"
import { names } from "../components/board.ts"

const el = (id: string) => document.getElementById(id)!
const piece = (code: string) =>
  `<span class="piece ${code === code.toLowerCase() ? "away" : ""} ${code.startsWith("+") ? "red" : ""}"><i>${names[code.toUpperCase()]}</i></span>`
function handRow(position: Position, color: Color) {
  const pieces = position
    .hand(color)
    .counts.filter(({ count }) => count > 0)
    .map(({ type, count }) => {
      const code = pieceTypeToSFEN(type)
      return `<span class="stock" data-from="${code}*" aria-label="${names[code]}${count}枚">${piece(code)}${count > 1 ? `<b>${count}</b>` : ""}</span>`
    })
    .join("")
  return `<span class="stock-list">${pieces}</span>`
}
export function diagram(position: Position, dest: string) {
  const [board] = position.sfen.split(" ")
  if (!board) throw Error("盤面がありません。")
  const cells = board.split("/").flatMap((rank, y) =>
    rank
      .replace(/\d/g, (n) => ".".repeat(+n))
      .match(/\+?./g)!
      .map((code, x) => {
        const pos = 9 - x + "abcdefghi".charAt(y)
        const label = 9 - x + "一二三四五六七八九".charAt(y)
        return `<div data-square="${pos}" class="${pos === dest ? "active" : ""}" aria-label="${label}${code === "." ? "空き" : (code === code.toUpperCase() ? "先手" : "後手") + names[code.toUpperCase()]}">${code === "." ? "" : piece(code)}</div>`
      }),
  )
  el("board").innerHTML = cells.join("")
  el("whiteHand").innerHTML = handRow(position, Color.WHITE)
  el("hand").innerHTML = handRow(position, Color.BLACK)
}
