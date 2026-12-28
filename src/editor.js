import {
  rememberCorrections,
  matchingCells,
  recognize,
  pieces,
} from "./recognize.js"

const ranks = "一二三四五六七八九"
const files = "９８７６５４３２１"
const limits = { R: 2, B: 2, G: 4, S: 4, N: 4, L: 4, P: 18, K: 2 }
const handTypes = Object.keys(limits).filter((t) => t !== "K")
const white = (code) => code !== "" && code === code.toLowerCase()
const owner = (code) => (white(code) ? "後手" : "先手")
const coord = (i) => files[i % 9] + ranks[Math.floor(i / 9)]

function mustPromote(i, code) {
  const row = Math.floor(i / 9)
  const rank = white(code) ? 8 - row : row
  return (
    (rank === 0 && /^[PL]$/i.test(code)) || (rank <= 1 && /^N$/i.test(code))
  )
}

function placedCode(i, code) {
  return mustPromote(i, code) ? "+" + code : code
}

export function toKif(board, hands, side, names) {
  const counts = { ...limits }
  for (const king of ["K", "k"]) {
    const positions = board.flatMap((code, i) =>
      code === king ? [coord(i)] : [],
    )
    if (!positions.length)
      throw Error(
        owner(king) +
          "の玉が0枚です。玉のマスをタップして「" +
          owner(king) +
          "」の「玉」を選んでください。",
      )
    if (positions.length > 1)
      throw Error(
        owner(king) +
          "の玉が" +
          positions.length +
          "枚です（" +
          positions.join("・") +
          "）。余分な玉をタップして修正してください。",
      )
  }
  const pawns = new Set()
  board.forEach((code, i) => {
    if (!code) return
    counts[code.at(-1).toUpperCase()]--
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
  function hand(w) {
    const list = []
    for (const t of handTypes) {
      const n = hands[w ? t.toLowerCase() : t] || 0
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
    if (counts[t] < 0)
      throw Error(
        names[t] +
          "が合計" +
          limits[t] +
          "枚を超えています。盤面と持ち駒を確認してください。",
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
    side + "番",
    "手数----指手---------消費時間--",
  ].join("\n")
}

export function setupEditor(names, makeCell, start) {
  const $ = (id) => document.getElementById(id)
  const dialog = $("scan"),
    picker = $("piecePicker")
  let result,
    selected,
    moving,
    sequence = 0
  for (const [id, labels] of [
    ["scanFiles", files],
    ["scanRanks", ranks],
  ]) {
    for (const text of labels) {
      const label = document.createElement("span")
      label.textContent = text
      $(id).append(label)
    }
  }
  const hands = new Map()
  for (const w of [false, true]) {
    const row = document.createElement("div")
    row.className = "tray"
    $(w ? "whiteHand" : "blackHand").append(row)
    for (const t of handTypes) {
      const label = document.createElement("label")
      label.textContent = names[t]
      const code = w ? t.toLowerCase() : t
      const input = document.createElement("select")
      input.setAttribute("aria-label", owner(code) + "の持ち駒 " + names[t])
      for (let n = 0; n <= limits[t]; n++)
        input.add(new Option(String(n), String(n)))
      hands.set(code, input)
      label.append(input)
      $(w ? "whiteCounts" : "blackCounts").append(label)
    }
  }
  function drawHands() {
    const near = $("blackHand").querySelector(".tray")
    const far = $("whiteHand").querySelector(".tray")
    near.replaceChildren()
    far.replaceChildren()
    for (const [code, input] of hands) {
      if (!Number(input.value)) continue
      const button = document.createElement("button")
      button.dataset.piece = code.toUpperCase()
      const face = document.createElement("span")
      face.textContent = names[button.dataset.piece]
      button.append(face)
      if (Number(input.value) > 1) {
        const count = document.createElement("small")
        count.textContent = input.value
        button.append(count)
      }
      button.setAttribute(
        "aria-label",
        owner(code) + "の持ち駒の" + face.textContent + input.value + "枚",
      )
      button.onclick = () => {
        const cancel = moving === code
        paint()
        if (cancel) return
        moving = code
        const chosen = (white(code) ? far : near).querySelector(
          '[data-piece="' + button.dataset.piece + '"]',
        )
        chosen.classList.add("chosen")
        chosen.setAttribute("aria-pressed", "true")
      }
      ;(white(code) ? far : near).append(button)
    }
  }
  $("editHands").onclick = () => $("handPicker").showModal()
  $("doneHands").onclick = () => $("handPicker").close()
  $("handPicker").onclose = () => paint()
  $("resetBoard").onclick = startManual
  function showKings() {
    const box = $("kingHints")
    box.replaceChildren()
    if (!result.source) return
    for (const king of ["K", "k"]) {
      const found = result.cells.filter((c) => c.code === king)
      if (found.length === 1 && !found[0].provisional) continue
      const suggested = result.cells.filter(
        (c) =>
          !c.edited &&
          c.suggest?.includes(king) &&
          !["K", "k"].includes(c.code),
      )
      const candidates =
        found.length > 1 ? found : [...found, ...suggested].slice(0, 3)
      const row = document.createElement("div")
      const title = document.createElement("b")
      title.textContent =
        owner(king) +
        "の玉" +
        (found.length === 1
          ? "は" + coord(found[0].index) + "と推定。元画像で確認してください。"
          : found.length === 0
            ? "を検出できませんでした。玉のマスを選んでください。"
            : "が" + found.length + "枚あります。違う駒を直してください。")
      row.append(title)
      for (const cell of candidates) {
        const btn = document.createElement("button")
        const tile = document.createElement("canvas")
        tile.width = 80
        tile.height = 88
        drawCrop(tile, cell.index)
        btn.append(tile, coord(cell.index))
        btn.onclick = () => edit(cell.index)
        gridButton(cell.index).classList.add("kingCandidate")
        row.append(btn)
      }
      box.append(row)
    }
  }
  function gridButton(i) {
    return $("scanBoard").children[i]
  }
  function drawCrop(crop, i) {
    const { source, x, y, dx, dy } = result
    crop
      .getContext("2d")
      .drawImage(
        source,
        x + (i % 9) * dx,
        y + Math.floor(i / 9) * dy,
        dx,
        dy,
        0,
        0,
        crop.width,
        crop.height,
      )
  }
  function setPiece(i, code) {
    // Moving a piece is not a correction to the glyph in the original image.
    result.cells[i] = { index: i, code: placedCode(i, code) }
  }
  function tapSquare(i) {
    const cells = result.cells
    const target = cells[i].code
    if (moving === undefined) {
      if (!target) {
        if (result.source) edit(i)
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
      const hand = hands.get(moving)
      hand.value = String(Number(hand.value) - 1)
      setPiece(i, moving)
    } else {
      const code = cells[moving].code
      if (target && white(target) !== white(code)) {
        const type = target.at(-1).toUpperCase()
        if (type === "K") {
          $("scanError").textContent = "玉は駒台に移せません。"
          return
        }
        const hand = hands.get(white(code) ? type.toLowerCase() : type)
        if (Number(hand.value) >= limits[type]) {
          $("scanError").textContent = names[type] + "の持ち駒が上限です。"
          return
        }
        hand.value = String(Number(hand.value) + 1)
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
    let count = 0
    result.cells.forEach(({ code, unsure }, i) => {
      const button = makeCell(code)
      if (i === result.lastFrom) button.classList.add("last-from")
      button.classList.toggle("uncertain", Boolean(unsure))
      button.setAttribute(
        "aria-label",
        coord(i) +
          (code ? owner(code) + pieces[code.toUpperCase()] : "空欄") +
          (unsure ? " 要確認" : ""),
      )
      button.onclick = () => tapSquare(i)
      grid.append(button)
      if (unsure) count++
    })
    showKings()
    $("scanNote").textContent = count
      ? "橙の点は要確認（" + count + "マス）"
      : ""
    $("scanError").textContent = ""
  }
  function edit(i) {
    selected = i
    const { source, cells } = result
    const crop = $("sample")
    crop.hidden = !source
    if (source) drawCrop(crop, i)
    $("squareName").textContent = coord(i) + " の駒を変更"
    const matches = matchingCells(cells, i)
    $("groupLabel").hidden = !matches.length
    $("groupEdit").checked = false
    $("matchNames").textContent =
      "似た駒も変更（" + matches.map(coord).join("・") + "）"
    for (const b of picker.querySelectorAll("[data-code]"))
      b.setAttribute("aria-pressed", String(b.dataset.code === cells[i].code))
    picker.showModal()
  }
  function choose(code) {
    if (code.toUpperCase() === "K") {
      for (const c of result.cells) {
        if (c.code === code && c.provisional) {
          c.code = c.alternative
          c.provisional = false
        }
      }
    }
    const indices =
      code.toUpperCase() !== "K" && $("groupEdit").checked
        ? matchingCells(result.cells, selected)
        : []
    for (const i of [selected, ...indices])
      Object.assign(result.cells[i], {
        code: placedCode(i, code),
        unsure: false,
        provisional: false,
        edited: true,
      })
    picker.close()
    paint()
    gridButton(selected).focus({ preventScroll: true })
  }
  for (const w of [false, true]) {
    for (const key of Object.keys(names)) {
      const code = w ? key.toLowerCase() : key
      const button = makeCell(code)
      button.dataset.code = code
      button.setAttribute("aria-label", (w ? "後手" : "先手") + pieces[key])
      button.onclick = () => choose(button.dataset.code)
      $(w ? "whiteChoices" : "blackChoices").append(button)
    }
  }
  $("emptySquare").onclick = () => choose("")
  $("cancelSquare").onclick = () => picker.close()
  // Older browsers lack native dialog light dismissal.
  if (!("closedBy" in dialog)) {
    let startedOutside = false
    function outside(event) {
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
  $("scanOpen").onclick = () => {
    $("scanError").textContent = ""
    $("scanStatus").textContent = ""
    startManual()
    $("scanFile").value = ""
    dialog.showModal()
    dialog.scrollTop = 0
  }
  dialog.oncancel = (event) => {
    if ($("scanForm").inert) event.preventDefault()
  }
  dialog.onclose = () => {
    sequence++
    result = null
    $("original").replaceChildren()
    $("kingHints").replaceChildren()
    $("sample").getContext("2d").clearRect(0, 0, 88, 96)
    $("scanFile").value = ""
  }
  function show(next) {
    result = next
    $("startScan").disabled = false
    $("scanStatus").textContent = ""
    $("scanFile").value = ""
    $("original").replaceChildren()
    $("originalDetails").open = false
    $("editHands").hidden = !next.source
    $("originalDetails").hidden = !next.source
    if (next.source) $("original").append(next.source)
    for (const input of hands.values()) {
      input.value = "0"
    }
    $("scanSide").value = "先手"
    paint()
  }
  function startManual() {
    sequence++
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
  $("scanFile").onchange = async (event) => {
    const file = event.target.files[0]
    if (!file) return
    const token = ++sequence
    $("scanError").textContent = ""
    $("startScan").disabled = true
    $("scanStatus").textContent = "盤面を読み取り中…"
    try {
      const data = await recognize(file)
      if (token === sequence) show(data)
    } catch (error) {
      if (token !== sequence) return
      $("scanStatus").textContent =
        error.name === "Error"
          ? error.message
          : "画像を開けません。PNGまたはJPEGを選んでください。"
    } finally {
      if (token === sequence) {
        event.target.value = ""
        $("startScan").disabled = false
      }
    }
  }
  $("startScan").onclick = async () => {
    const button = $("startScan")
    try {
      const hand = Object.fromEntries(
        Array.from(hands, ([key, input]) => [key, Number(input.value)]),
      )
      const kif = toKif(
        result.cells.map((c) => c.code),
        hand,
        $("scanSide").value,
        names,
      )
      button.disabled = true
      $("scanForm").inert = $("scanFile").disabled = true
      if (await start(kif)) {
        rememberCorrections(result.cells)
        dialog.close()
      } else
        $("scanError").textContent =
          "検討を開始できません。玉への王手、手番、通信状態を確認してください。"
    } catch (error) {
      $("scanError").textContent = error.message
      if (error.message.includes("の玉") && $("kingHints").childElementCount)
        $("kingHints").scrollIntoView({ block: "center" })
    } finally {
      $("scanForm").inert = $("scanFile").disabled = false
      button.disabled = false
    }
  }
}
