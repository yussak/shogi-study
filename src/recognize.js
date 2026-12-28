// All measurements are in image coordinates; never assume a status-bar height.
function grid(profile, minPitch, maxPitch, minOrigin, maxOrigin) {
  const peaks = []
  for (let i = 1; i < profile.length - 1; i++) {
    if (
      profile[i] > 0.22 &&
      profile[i] >= profile[i - 1] &&
      profile[i] > profile[i + 1]
    )
      peaks.push(i)
  }
  let best = { score: 0 }
  for (const start of peaks) {
    if (start < minOrigin || start > maxOrigin) continue
    for (const end of peaks) {
      const pitch = (end - start) / 9
      if (pitch < minPitch || pitch > maxPitch) continue
      let score = 0,
        hits = 0
      for (let i = 0; i < 10; i++) {
        const p = Math.round(start + i * pitch)
        const peak = Math.max(profile[p], profile[p - 1], profile[p + 1])
        if (peak > 0.35) hits++
        score += peak
      }
      if (hits >= 9 && score > best.score) best = { start, pitch, score }
    }
  }
  if (!best.score)
    throw Error(
      "盤の線が見つかりません。盤全体が入った縦向きのスクショを選んでください。",
    )
  return best
}

export function locate({ data, width, height }) {
  // Long, dark lines survive text, wood grain and the hint arrow.
  const rows = new Float32Array(height)
  const cols = new Float32Array(width)
  const dark = (i) => data[4 * i] + data[4 * i + 1] < 305
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (dark(y * width + x)) rows[y] += 1 / width
  const y = grid(rows, width * 0.092, width * 0.131, 1, height - width * 0.82)
  const bottom = Math.round(y.start + y.pitch * 9)
  for (let j = y.start; j < bottom; j++)
    for (let x = 0; x < width; x++)
      if (dark(j * width + x)) cols[x] += 1 / (bottom - y.start)
  const x = grid(cols, y.pitch * 0.86, y.pitch * 1.03, 1, width * 0.15)
  return { x: x.start, y: y.start, dx: x.pitch, dy: y.pitch }
}

export const pieces = {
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

// Sample the centre of each square. Ignore the border, vertex dots and green arrows.
const W = 44,
  H = 64
function ink(data) {
  const black = [],
    red = []
  for (let i = 0; i < W * H; i++) {
    const r = data[i * 4],
      g = data[i * 4 + 1],
      b = data[i * 4 + 2]
    if (r > 125 && g < 110 && r - g > 72 && b < 140) red.push(i)
    else if (r < 138 && g < 126 && b < 120 && g - r < 22) black.push(i)
  }
  return red.length > 52 && red.length > black.length
    ? { pixels: red, promoted: true }
    : { pixels: black, promoted: false }
}

// Normalize the ink bounding box. Average small neighbourhoods to tolerate
// resampling, stroke thickness and differences between device fonts.
function descriptor(pixels) {
  let left = W,
    right = 0,
    top = H,
    bottom = 0
  for (const i of pixels) {
    const x = i % W,
      y = Math.floor(i / W)
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  const out = new Float32Array(12 * 24)
  for (const i of pixels) {
    const u = (((i % W) - left) * 11) / Math.max(1, right - left)
    const v = ((Math.floor(i / W) - top) * 23) / Math.max(1, bottom - top)
    const x = Math.floor(u),
      y = Math.floor(v)
    for (let j = y; j <= Math.min(23, y + 1); j++)
      for (let k = x; k <= Math.min(11, x + 1); k++)
        out[j * 12 + k] += (1 - Math.abs(u - k)) * (1 - Math.abs(v - j))
  }
  const norm = Math.hypot(...out) || 1
  return out.map((v) => v / norm)
}

function similarity(a, b) {
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i]
  return sum
}

function canvas(width, height) {
  const el = document.createElement("canvas")
  el.width = width
  el.height = height
  return el.getContext("2d", { willReadFrequently: true })
}

// Approximate ink densities read visually from the two-line 玉将 in the
// supplied examples (upright, 12 columns). Stroke peaks are quite different
// from the thin strokes of generic Japanese fonts. No square coordinates.
function brushKing() {
  const rows = [
    "000002774000",
    "000489999000",
    "017999996000",
    "002159800000",
    "000049810000",
    "000599974000",
    "000899997000",
    "000159800680",
    "000049800799",
    "097499941089",
    "089999999200",
    "049973003000",
    "002200015960",
    "016901799850",
    "307903763000",
    "768909384350",
    "299827194820",
    "038903276110",
    "269969999982",
    "979845028200",
    "517929628100",
    "107903728100",
    "006800398000",
    "002500095000",
  ]
  const values = Array.from(rows.join(""), Number)
  const norm = Math.hypot(...values)
  return Float32Array.from(values, (v) => v / norm)
}

// Keep only normalized, explicitly confirmed glyphs in this page's memory.
// A correction replaces stale labels for the same glyph, including rotated copies.
const samples = []
export function rememberCorrections(cells) {
  for (const { code, feature, edited, promoted } of cells) {
    if (!edited || !feature || !code || code.startsWith("+") !== promoted)
      continue
    const type = code.toUpperCase()
    const upright = type === code ? feature : feature.slice().reverse()
    for (let i = samples.length - 1; i >= 0; i--) {
      if (similarity(samples[i].feature, upright) > 0.97) samples.splice(i, 1)
    }
    samples.push({ type, feature: upright, confirmed: true })
    if (samples.length > 48) samples.shift()
  }
}

let templates
function makeTemplates() {
  const ctx = canvas(W, H)
  const result = [{ type: "K", feature: brushKing() }]
  for (const [type, text] of [
    ...Object.entries(pieces),
    ["K", "王将"],
    ["+S", "全"],
    ["+S", "金"],
    ["+N", "圭"],
    ["+L", "杏"],
    ["+R", "竜王"],
    ["+B", "竜馬"],
  ]) {
    for (const font of ["serif", "sans-serif"]) {
      ctx.fillStyle = "white"
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = "black"
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"
      ctx.font = "bold " + (text.length === 1 ? 40 : 31) + "px " + font
      Array.from(text).forEach((ch, i) =>
        ctx.fillText(ch, W / 2, text.length === 1 ? 32 : 16 + 32 * i),
      )
      const feature = descriptor(ink(ctx.getImageData(0, 0, W, H).data).pixels)
      result.push({ type, feature })
    }
  }
  return result
}

// The light wooden piece widens toward its base. Compare both shoulders,
// avoiding the glyph and the coloured marker in the corner of the square.
function direction(ctx, source, x, y, dx, dy) {
  ctx.drawImage(source, x, y, dx, dy, 0, 0, W, H)
  const data = ctx.getImageData(0, 0, W, H).data
  function shoulders(row) {
    let sum = 0
    for (let j = row; j < row + 11; j++) {
      for (const k of [5, 6, 7, 36, 37, 38]) {
        const p = 4 * (j * W + k)
        sum += data[p + 1] + data[p + 2]
      }
    }
    return sum / 132
  }
  return Math.max(-1, Math.min(1, (shoulders(43) - shoulders(10)) / 36))
}

// In the two-character design the ink for 歩兵 is unusually narrow, while
// 飛車 is nearly as wide as the piece. Keep this a weak cue, since fonts vary.
const inkWidth = {
  P: 0.34,
  L: 0.41,
  N: 0.45,
  S: 0.53,
  G: 0.51,
  B: 0.54,
  R: 0.64,
  K: 0.56,
  "+P": 0.25,
  "+S": 0.5,
  "+L": 0.5,
  "+N": 0.5,
  "+B": 0.55,
  "+R": 0.57,
}

function classify(ctx, source, x, y, dx, dy) {
  ctx.drawImage(
    source,
    x + 0.15 * dx,
    y + 0.06 * dy,
    0.7 * dx,
    0.88 * dy,
    0,
    0,
    W,
    H,
  )
  const { pixels, promoted } = ink(ctx.getImageData(0, 0, W, H).data)
  if (pixels.length < 55) return { code: "", unsure: pixels.length > 20 }
  const columns = pixels.map((p) => p % W)
  const width = (0.7 * (Math.max(...columns) - Math.min(...columns) + 1)) / W
  const feature = descriptor(pixels)
  const facing = direction(ctx, source, x, y, dx, dy)
  const scores = new Map()
  for (const t of [...templates, ...samples]) {
    if (t.type.startsWith("+") !== promoted) continue
    for (const white of [false, true]) {
      const code = white ? t.type.toLowerCase() : t.type
      const match = similarity(
        feature,
        white ? t.feature.slice().reverse() : t.feature,
      )
      if (t.confirmed && match < 0.91) continue
      const score =
        match +
        (t.confirmed ? 0.06 : 0) -
        Math.max(0, white ? facing : -facing) * 0.18 -
        Math.abs(width - inkWidth[t.type]) * 0.23
      scores.set(code, Math.max(score, scores.get(code) || 0))
    }
  }
  const ranked = [...scores].sort((a, b) => b[1] - a[1])
  const [[code, score], second] = ranked
  const alternative = ranked.find(([key]) => key.toUpperCase() !== "K")[0]
  return {
    code,
    ...(!promoted && { scores, alternative, facing }),
    promoted,
    unsure: score < 0.81 || score - second[1] < 0.025,
    feature,
  }
}

// Jointly compare both sides. The two 玉将 impressions often match one
// another after a half turn, even when neither matches the system font.
export function resolveKings(cells) {
  const occupied = cells.filter((c) => c.scores && !c.promoted)
  const choices = ["K", "k"].map((side) => {
    const candidates = []
    for (const cell of occupied) {
      const score = cell.scores.get(side)
      const gap = score - cell.scores.get(cell.alternative)
      const facing = side === "K" ? cell.facing : -cell.facing
      if (facing < -0.6) continue
      candidates.push({ cell, side, rank: score + gap * 0.65, gap })
    }
    candidates.sort((a, b) => b.rank - a.rank)
    for (const c of candidates.slice(0, 3)) (c.cell.suggest ??= []).push(side)
    return [
      ...candidates.filter((c) => c.gap >= -0.14).slice(0, 6),
      { rank: 0.65 },
    ]
  })
  let best = -Infinity,
    pair
  for (const black of choices[0])
    for (const white of choices[1]) {
      const a = black.cell,
        b = white.cell
      let rank = black.rank + white.rank
      if (a && b) {
        if (a === b) continue
        const distance = Math.max(
          Math.abs((a.index % 9) - (b.index % 9)),
          Math.abs(Math.floor(a.index / 9) - Math.floor(b.index / 9)),
        )
        if (distance < 2) continue
        const match = similarity(a.feature, b.feature.slice().reverse())
        rank += Math.max(0, match - 0.85) * 0.55
      }
      if (rank > best) {
        best = rank
        pair = [black, white]
      }
    }
  for (const c of occupied) {
    const selected = pair.find((p) => p.cell === c)
    const next = selected?.side ?? c.alternative
    if (c.code !== next) {
      c.code = next
      c.unsure = true
    }
    if (selected && (selected.gap < 0.03 || c.unsure)) c.provisional = true
    delete c.scores
  }
}

export function matchingCells(cells, index) {
  const sample = cells[index].feature
  if (!sample) return []
  return cells.flatMap((cell, i) =>
    i !== index &&
    cell.feature &&
    cell.promoted === cells[index].promoted &&
    similarity(sample, cell.feature) > 0.955
      ? [i]
      : [],
  )
}

export async function recognize(file) {
  const bitmap = await createImageBitmap(file)
  try {
    const ratio = bitmap.height / bitmap.width
    if (ratio < 0.9 || ratio > 4 || bitmap.width < 280)
      throw Error("盤全体が入った縦向きのスクショを選んでください。")
    const src = canvas(720, Math.round(720 * ratio))
    src.drawImage(bitmap, 0, 0, 720, src.canvas.height)
    const { x, y, dx, dy } = locate(
      src.getImageData(0, 0, 720, src.canvas.height),
    )
    templates ??= makeTemplates()
    const tile = canvas(W, H)
    const cells = Array.from({ length: 81 }, (_, i) =>
      classify(
        tile,
        src.canvas,
        x + (i % 9) * dx,
        y + Math.floor(i / 9) * dy,
        dx,
        dy,
      ),
    )
    cells.forEach((cell, index) => (cell.index = index))
    resolveKings(cells)
    return { cells, source: src.canvas, x, y, dx, dy }
  } finally {
    bitmap.close()
  }
}
