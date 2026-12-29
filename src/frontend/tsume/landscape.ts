// 稜線と松の枝を固定シードで描く。
export function landscape() {
  let seed = 413
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  function ridge(points: number[], color: string) {
    let path = "M0 170"
    for (let x = 0; x < 480; x++) {
      const u = ((points.length - 1) * x) / 480
      const i = Math.floor(u)
      const y =
        points[i] +
        (points[i + 1] - points[i]) * (u - i) +
        1.2 * Math.sin(x / 4) +
        random() * 3
      path += "L" + x + " " + y.toFixed(1)
    }
    return '<path fill="' + color + '" d="' + path + 'L480 170Z"/>'
  }
  function tree(x: number, y: number, h: number) {
    let d = "M-1 0L0 -80L1 0"
    for (let i = 0; i < 35; i++) {
      const width = (1 + i / 3) * (0.4 + random() * 0.7)
      const top = -80 + i * 1.85
      d += "M0 " + top
      for (let j = 0; j < 10; j++)
        d += "l" + (width * (i % 2 ? 1 : -1)) / 10 + " " + (random() * 2 - 0.6)
      d += "L0 " + (top + 8)
    }
    return (
      '<path transform="translate(' +
      x +
      " " +
      y +
      ") scale(" +
      h / 80 +
      ')" d="' +
      d +
      '"/>'
    )
  }
  let trees = ""
  for (let x = 0; x < 480; x += 3) {
    const y = 158 - Math.pow(Math.abs(x - 208) / 275, 2) * 60
    trees += tree(x, y + 5, random() * (160 - y) * 0.85 + 6)
  }
  return `<svg viewBox="0 0 480 170" aria-hidden="true">
  <defs><linearGradient id="mist" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity=".06"/></linearGradient>
  <mask id="fade"><rect width="480" height="170" fill="url(#mist)"/></mask></defs>
  <g mask="url(#fade)">
  <circle fill="#d35132" cx="334" cy="55" r="32"/>
  ${ridge([85, 72, 95, 89, 76, 50, 62, 40, 68, 81, 70, 83, 60, 75, 53, 81], "#a3b5a6")}
  ${ridge([82, 97, 82, 112, 99, 81, 86, 67, 82, 98, 106, 91, 78, 65, 46], "#64887a")}
  ${ridge([98, 87, 94, 108, 125, 110, 101, 110, 122, 116, 103, 92, 96, 83, 78], "#37665b")}
  <g fill="#103b32">${trees}<path d="M0 121Q200 200 480 96V170H0Z"/></g>
  </g><path stroke="#28463f" fill="none" stroke-width="1.6" d="M83 40q7 0 12 6q1-6 9-10M114 28q6 0 9 4q2-5 7-7M127 50q5 0 8 4q2-5 7-7"/></svg>`
}
