import { $ } from "./dom.ts"
import type { Evidence } from "../state/state.ts"
import type { Candidate } from "../../shared/types/contracts.ts"
import {
  moveLabel,
  reasonFor,
  displayScore,
  scoreText,
  outlook,
} from "../services/feedback.ts"

export function showEvidence(
  { black, white, plans, threat, checked, events }: Evidence,
  first: Candidate | undefined,
  mine: boolean,
  reverse: boolean,
) {
  const whyPanel = $("whyPanel")
  whyPanel.replaceChildren()
  function add(parent: HTMLElement, tag: string, text: string | number) {
    const node = document.createElement(tag)
    node.textContent = String(text)
    parent.append(node)
    return node
  }

  const [self, them] = reverse ? [white, black] : [black, white]
  const owner = (side: string) =>
    (side === "white") === reverse ? "自分" : "相手"
  const mover = mine ? "自分" : "相手"
  const opponent = mine ? "相手" : "自分"
  const [best, other] = plans

  if (!first || first.score.type !== "cp") return
  add(whyPanel, "b", outlook(displayScore(first.score, mine)).label)
  const score = displayScore(first.score, mine)
  const favored = score.value > 0 ? "自分" : "相手"
  const defending = score.value > 0 ? "相手" : "自分"
  const king = score.value > 0 ? them : self
  const rival = score.value > 0 ? self : them
  const ahead = Math.abs(score.value) > 100
  let fact = ""
  if (ahead && king.escapes < rival.escapes)
    fact =
      defending +
      "の玉の逃げ道は" +
      king.escapes +
      "マス、" +
      favored +
      "の玉は" +
      rival.escapes +
      "マスです。"
  else if (ahead && king.attackers.length > rival.attackers.length)
    fact =
      defending +
      "の玉の周囲に" +
      favored +
      "の駒が" +
      king.attackers.length +
      "枚利いています。"
  else if (ahead && rival.material > king.material)
    fact =
      favored + "が歩" + (rival.material - king.material) + "枚分の駒得です。"

  const reading = events.slice(0, 6).filter((e) => e.check || e.capture)
  const event = ahead
    ? reading.find((e) => owner(e.side) === favored && e.check) ||
      reading.find((e) => owner(e.side) === favored) ||
      reading[0]
    : reading[0]
  let line = ""
  if (event) {
    const captured = event.capture === "と" ? "と金" : event.capture
    line =
      "第1候補の読み筋では、" +
      owner(event.side) +
      "が" +
      event.move +
      (event.check ? "で王手をかけます。" : "で" + captured + "を取ります。")
  }
  add(whyPanel, "p", fact + line || reasonFor(first.reason, mine))

  const comparison = document.createElement("details")
  whyPanel.append(comparison)
  add(comparison, "summary", "読み筋と着手後の比較")
  add(comparison, "b", "第1候補の読み筋")
  add(comparison, "div", first.notation.join(" ")).className = "whyLine"
  if (threat) {
    add(comparison, "b", "仮に" + opponent + "が先に指せたら")
    add(
      comparison,
      "p",
      opponent +
        "の狙いは" +
        moveLabel(threat.move, threat.notation[0]) +
        "です。",
    )
    add(comparison, "div", threat.notation.join(" ")).className = "whyLine"
  } else if (checked) {
    add(
      comparison,
      "p",
      mover + "の玉に王手がかかっているため、手番を渡す仮定は省きました。",
    )
  }

  for (const plan of plans) {
    const { reply, notation, kind, effect, rank } = plan
    const score =
      reply?.score.type === "cp"
        ? scoreText(displayScore(reply.score, !mine))
        : ""
    const title = [
      rank ? "第" + rank + "候補" : "参考手",
      notation,
      kind,
      score,
    ]
    add(comparison, "b", title.filter(Boolean).join("　"))
    if (effect) add(comparison, "p", reasonFor(effect, mine) + "手です。")
    add(
      comparison,
      "div",
      [notation, ...(reply?.notation || [])].join(" "),
    ).className = "whyLine"
  }
  if (
    best?.reply?.score.type === "cp" &&
    other?.reply?.score.type === "cp" &&
    best.reply.depth === other.reply.depth
  ) {
    const diff =
      displayScore(best.reply.score, !mine).value -
      displayScore(other.reply.score, !mine).value
    const better = diff > 0 ? best : other
    const worse = diff > 0 ? other : best
    add(
      comparison,
      "p",
      diff === 0
        ? "この二手の評価は同じです。"
        : "追加の読みでは、" +
            worse.notation +
            "より" +
            better.notation +
            "の方が自分にとって" +
            Math.abs(diff) +
            "点有利です。",
    )
  }
  add(
    comparison,
    "small",
    "着手後に再解析したため、候補一覧と評価が異なる場合があります。",
  )

  const details = document.createElement("details")
  whyPanel.append(details)
  add(details, "summary", "駒の働きと玉の安全度")
  const table = document.createElement("table")
  details.append(table)
  for (const [label, key] of [
    ["", ""],
    ["駒の合計", "material"],
    ["持ち駒", "hand"],
    ["玉の逃げ道", "escapes"],
    ["玉に隣接する金銀", "guards"],
    ["玉周辺に利く敵駒", "attackers"],
    ["利きのあるマス", "reach"],
    ["敵の利きにある駒", "targets"],
  ] as const) {
    const row = table.insertRow()
    add(row, "th", label)
    for (const side of [self, them]) {
      const value = key ? side[key] : ""
      add(
        row,
        key ? "td" : "th",
        !key
          ? side === self
            ? "自分"
            : "相手"
          : Array.isArray(value)
            ? value.join("・") || "なし"
            : value,
      )
    }
  }
  add(
    details,
    "small",
    "駒の合計は持ち駒を含み、歩1・香3・桂4・銀5・金6・角8・飛10で換算。成駒は元の駒で数えます。形勢の点数とは別の目安です。",
  )
}
