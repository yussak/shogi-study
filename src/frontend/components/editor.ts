import { requiredAt } from "../../shared/arrays.ts"
import { $, message, pieceFace } from "./dom.ts"
type Board = { cells: { code: string }[]; lastFrom?: number }
type Names = Record<string, string>
type Hands = Record<string, number>

const pieces: Names = {
  P: "歩兵",
  L: "香車",
  N: "桂馬",
  S: "銀将",
  G: "金将",
  B: "角行",
  R: "飛車",
  K: "玉将",
  "+P": "と",
  "+L": "成香",
  "+N": "成桂",
  "+S": "成銀",
  "+B": "龍馬",
  "+R": "龍王",
}

const ranks = "一二三四五六七八九"
const files = "９８７６５４３２１"
const limits: Hands = { R: 2, B: 2, G: 4, S: 4, N: 4, L: 4, P: 18, K: 2 }
const handTypes = Object.keys(limits).filter((t) => t !== "K")
const white = (code: string) => code !== "" && code === code.toLowerCase()
const owner = (code: string) => (white(code) ? "後手" : "先手")
const coord = (i: number) => files.charAt(i % 9) + ranks.charAt(Math.floor(i / 9))

function mustPromote(i: number, code: string) {
  const row = Math.floor(i / 9)
  const rank = white(code) ? 8 - row : row
  return (
    (rank === 0 && /^[PL]$/i.test(code)) || (rank <= 1 && /^N$/i.test(code))
  )
}

function placedCode(i: number, code: string) {
  return mustPromote(i, code) ? "+" + code : code
}

export function toKif(board: string[], hands: Hands, names: Names, side = "b") {
  const counts = { ...limits }
  for (const king of ["K", "k"]) {
    const positions = board.flatMap((code, i) =>
      code === king ? [coord(i)] : [],
    )
    if (positions.length !== 1) throw Error(owner(king) + "の玉は1枚必要です。")
  }
  const pawns = new Set()
  board.forEach((code, i) => {
    if (!code) return
    const type = code.slice(-1).toUpperCase()
    if (counts[type] === undefined) throw Error("不正な駒です。")
    counts[type]--
    if (mustPromote(i, code))
      throw Error(
        coord(i) + "の駒は行き場がありません。成りと向きを確認してください。",
      )
    if (code.toUpperCase() !== "P") return
    const key = code + (i % 9)
    if (pawns.has(key))
      throw Error(owner(code) + "の" + files[i % 9] + "筋が二歩です。")
    pawns.add(key)
  })
  function hand(w: boolean) {
    const list = []
    for (const t of handTypes) {
      const n = hands[w ? t.toLowerCase() : t] || 0
      if (counts[t] === undefined) throw Error("不正な持ち駒です。")
      counts[t] -= n
      if (n)
        list.push(
          names[t] +
            (n === 1
              ? ""
              : (n >= 10 ? "十" : "") + (ranks[(n % 10) - 1] || "")),
        )
    }
    return list.join("　") || "なし"
  }
  const top = hand(true),
    bottom = hand(false)
  for (const t of handTypes)
    if (counts[t] !== 0)
      throw Error(
        names[t] +
          "が合計" +
          limits[t] +
          "枚ではありません。盤面と持ち駒を確認してください。",
      )
  const border = "+---------------------------+"
  const rows = Array.from(
    ranks,
    (rank, r) =>
      "|" +
      board
        .slice(9 * r, 9 * r + 9)
        .map(
          (code) =>
            (white(code) ? "v" : " ") + (names[code.toUpperCase()] || "・"),
        )
        .join("") +
      "|" +
      rank,
  )
  return [
    "後手の持駒：" + top,
    "  " + Array.from(files).join(" "),
    border,
    ...rows,
    border,
    "先手の持駒：" + bottom,
    side === "w" ? "後手番" : "先手番",
    "手数----指手---------消費時間--",
  ].join("\n")
}

export function setupEditor(
  names: Names,
  makeCell: (piece: string, flipped: boolean) => HTMLButtonElement,
  start: (kif: string, side: string) => Promise<boolean | undefined>,
) {
  const dialog = $("scan")
  let result: Board, moving: number | string | undefined
  const side = $("editSide")
  const reversed = () => side.value === "w"
  function orient() {
    for (const [id, labels] of [
      ["scanFiles", files],
      ["scanRanks", ranks],
    ] as const) {
      const axis = Array.from(labels, (text) => {
        const label = document.createElement("span")
        label.textContent = text
        return label
      })
      $(id).replaceChildren(...(reversed() ? axis.reverse() : axis))
    }
    $("scanFiles").before($(reversed() ? "blackHand" : "whiteHand"))
    $("editTools").before($(reversed() ? "whiteHand" : "blackHand"))
    paint()
  }
  side.onchange = orient
  let hands: Hands
  for (const w of [false, true]) {
    const row = document.createElement("div")
    row.className = "tray"
    $(w ? "whiteHand" : "blackHand").append(row)
  }
  function drawHands() {
    const near = $("blackHand").querySelector(".tray")!
    const far = $("whiteHand").querySelector(".tray")!
    near.replaceChildren()
    far.replaceChildren()
    for (const [code, amount] of Object.entries(hands)) {
      if (!amount) continue
      const button = document.createElement("button")
      button.dataset.piece = code.toUpperCase()
      const name = names[button.dataset.piece]
      if (!name) throw Error("不正な持ち駒です。")
      const face = pieceFace(name)
      button.append(face)
      if (amount > 1) {
        const count = document.createElement("small")
        count.textContent = String(amount)
        button.append(count)
      }
      button.setAttribute(
        "aria-label",
        owner(code) + "の持ち駒の" + face.textContent + amount + "枚",
      )
      button.onclick = () => {
        const cancel = moving === code
        paint()
        if (cancel) return
        moving = code
        const chosen = (white(code) ? far : near).querySelector(
          '[data-piece="' + button.dataset.piece + '"]',
        )!
        chosen.classList.add("chosen")
        chosen.setAttribute("aria-pressed", "true")
      }
      ;(white(code) ? far : near).append(button)
    }
  }
  $("resetBoard").onclick = startManual
  function gridButton(i: number) {
    return $("scanBoard").children[reversed() ? 80 - i : i] as HTMLButtonElement
  }
  function setPiece(i: number, code: string) {
    result.cells[i] = { code: placedCode(i, code) }
  }
  function tapSquare(i: number) {
    const cells = result.cells
    const target = requiredAt(cells, i).code
    if (moving === undefined) {
      if (!target) {
        return
      }
      moving = i
      gridButton(i).classList.add("chosen")
      gridButton(i).setAttribute("aria-pressed", "true")
      return
    }
    if (moving === i) {
      const next = target.startsWith("+") ? target.slice(1) : "+" + target
      if (pieces[next.toUpperCase()] && !mustPromote(i, next)) setPiece(i, next)
      paint()
      gridButton(i).focus({ preventScroll: true })
      return
    }
    if (typeof moving === "string") {
      if (target) return
      const amount = hands[moving]
      if (!amount) return
      hands[moving] = amount - 1
      setPiece(i, moving)
    } else {
      const code = requiredAt(cells, moving).code
      if (target && white(target) !== white(code)) {
        const type = target.at(-1)!.toUpperCase()
        if (type === "K") {
          $("scanError").textContent = "玉は駒台に移せません。"
          return
        }
        const key = white(code) ? type.toLowerCase() : type
        hands[key] = (hands[key] ?? 0) + 1
        setPiece(moving, "")
      } else {
        setPiece(moving, target)
      }
      setPiece(i, code)
    }
    result.lastFrom = typeof moving === "number" ? moving : undefined
    paint()
    gridButton(i).focus({ preventScroll: true })
  }

  function paint() {
    moving = undefined
    drawHands()
    const grid = $("scanBoard")
    grid.replaceChildren()
    result.cells.forEach(({ code }, i) => {
      const button = makeCell(code, reversed())
      if (i === result.lastFrom) button.classList.add("last-from")
      button.setAttribute(
        "aria-label",
        coord(i) + (code ? owner(code) + pieces[code.toUpperCase()] : "空欄"),
      )
      button.onclick = () => tapSquare(i)
      if (reversed()) grid.prepend(button)
      else grid.append(button)
    })
    $("scanError").textContent = ""
  }
  // Older browsers lack native dialog light dismissal.
  if (!Reflect.has(dialog, "closedBy")) {
    let startedOutside = false
    function outside(event: MouseEvent) {
      if (event.target !== dialog) return false
      const { left, right, top, bottom } = dialog.getBoundingClientRect()
      const { clientX: x, clientY: y } = event
      return x < left || x >= right || y < top || y >= bottom
    }
    dialog.onpointerdown = (event) => {
      startedOutside = outside(event)
    }
    dialog.onclick = (event) => {
      if (startedOutside && outside(event) && !$("scanForm").inert)
        dialog.close()
      startedOutside = false
    }
  }
  function openEditor() {
    $("scanError").textContent = ""
    side.value = $("mySide").value
    startManual()
    orient()
    dialog.showModal()
    dialog.scrollTop = 0
  }
  dialog.oncancel = (event) => {
    if ($("scanForm").inert) event.preventDefault()
  }
  function show(next: Board) {
    result = next
    hands = {}
    for (const type of handTypes) {
      hands[type] = hands[type.toLowerCase()] = 0
    }
    $("startScan").disabled = false
    paint()
  }
  function startManual() {
    const rows = [
      "lnsgkgsnl",
      ".r.....b.",
      "ppppppppp",
      ".........",
      ".........",
      ".........",
      "PPPPPPPPP",
      ".B.....R.",
      "LNSGKGSNL",
    ]
    show({
      cells: Array.from(rows.join(""), (code) => ({
        code: code === "." ? "" : code,
      })),
    })
  }
  $("startScan").onclick = async () => {
    const button = $("startScan")
    try {
      const kif = toKif(
        result.cells.map((c) => c.code),
        hands,
        names,
        side.value,
      )
      button.disabled = true
      $("scanForm").inert = true
      if (await start(kif, side.value)) {
        dialog.close()
      } else
        $("scanError").textContent =
          "この局面から開始できません。相手玉への王手や通信状態を確認してください。"
    } catch (error) {
      $("scanError").textContent = message(error)
    } finally {
      $("scanForm").inert = false
      button.disabled = false
    }
  }
  return openEditor
}
