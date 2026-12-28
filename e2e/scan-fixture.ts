import type { Page } from "@playwright/test"

// Transcribed boards, stored separately from the recognizer. One square per token.
export const positions = [
  [
    ". n . . . . . . .",
    "l r . . . . +P P .",
    "p . p . k . G . p",
    ". . . p p . . g .",
    ". p . . . +B . . P",
    ". . P . P . . . .",
    "P P S . +b +s . s N",
    ". . K R . . . p .",
    "L N . . . . . . L",
  ],
  [
    "l . . . +R . g . l",
    ". . . g . . s . k",
    ". . n p . p g p B",
    ". . S . . . . . p",
    "P . P . p . . N .",
    ". r s P P B . . P",
    "L . . . . P . . .",
    ". K G . . . . . .",
    ". N . . . . . . L",
  ],
].map((rows) => rows.join(" ").split(" "))

export async function sample(
  page: Page,
  index: number,
  width = 576,
  kingLabel = "玉将",
) {
  const uri = await page.evaluate(
    ({ board, width, index, kingLabel }) => {
      const canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = Math.round((1280 * width) / 576)
      const ctx = canvas.getContext("2d")!
      ctx.scale(width / 576, width / 576)
      ctx.fillStyle = "#ffdead"
      ctx.fillRect(0, 0, 576, 1280)
      ctx.fillStyle = "#efac60"
      ctx.fillRect(0, 100, 576, 745)
      ctx.translate(4, 169)
      const w = 562 / 9,
        h = 615 / 9
      ctx.fillStyle = "#efc080"
      ctx.fillRect(0, 0, w * 9, h * 9)
      ctx.strokeStyle = "#341704"
      ctx.lineWidth = 1.5
      for (let i = 0; i <= 9; i++) {
        ctx.beginPath()
        ctx.moveTo(0, i * h)
        ctx.lineTo(9 * w, i * h)
        ctx.moveTo(i * w, 0)
        ctx.lineTo(i * w, 9 * h)
        ctx.stroke()
      }
      const labels: Record<string, string> = {
        P: "歩兵",
        L: "香車",
        N: "桂馬",
        S: "銀将",
        G: "金将",
        B: "角行",
        R: "飛車",
        K: kingLabel,
        "+P": "と",
        "+S": "全",
        "+R": "龍王",
        "+B": "龍馬",
      }
      board.forEach((key, i) => {
        if (key === ".") return
        ctx.save()
        ctx.translate(((i % 9) + 0.5) * w, (Math.floor(i / 9) + 0.5) * h)
        if (key === key.toLowerCase()) ctx.rotate(Math.PI)
        ctx.fillStyle = "#f9e2be"
        ctx.beginPath()
        ctx.moveTo(0, -29)
        ctx.lineTo(19, -23)
        ctx.lineTo(27, 30)
        ctx.lineTo(-27, 30)
        ctx.lineTo(-19, -23)
        ctx.fill()
        ctx.textAlign = "center"
        ctx.textBaseline = "middle"
        ctx.fillStyle = key.startsWith("+") ? "#c71929" : "#15100a"
        const chars = labels[key.toUpperCase()]
        ctx.scale(1, 0.87)
        ctx.font = chars.length === 1 ? "bold 39px serif" : "bold 30px serif"
        if (width === 922) {
          ctx.scale(key.toUpperCase() === "P" ? 0.76 : 1.07, 1)
          ctx.font =
            chars.length === 1 ? "bold 40px sans-serif" : "bold 29px sans-serif"
        }
        Array.from(chars).forEach((ch, j) =>
          ctx.fillText(ch, 0, chars.length === 1 ? 3 : -12 + 29 * j),
        )
        ctx.restore()
      })
      if (index === 1) {
        ctx.fillStyle = "rgba(223,45,30,.35)"
        ctx.font = "bold 88px sans-serif"
        ctx.fillText("終盤道場", 165, 312)
      }
      return canvas.toDataURL("image/jpeg", 0.91)
    },
    { board: positions[index], width, index, kingLabel },
  )
  return Buffer.from(uri.split(",")[1], "base64")
}
