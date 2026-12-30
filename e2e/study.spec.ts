import { test, expect, type Page } from "./test.ts"
import { outlook } from "../src/frontend/services/feedback.ts"

const currentMove = (page: Page) =>
  page.locator("#branchTitle:visible, #record:visible option:checked")
const rate = (value: number) => outlook({ type: "cp", value }).width + "%"

async function flipForTest(page: Page) {
  const side = page.locator("#mySide")
  await side.selectOption((await side.inputValue()) === "b" ? "w" : "b")
}

test("候補から着手し、本譜の同じ手数に戻る", async ({ page }) => {
  await page.goto("/?example=opening")
  await expect(page.locator("#ply")).toHaveValue("3")
  await expect(page.locator("#turn")).toHaveText("自分の番")
  for (const tray of ["#near .tray", "#far .tray"]) {
    await expect(page.locator(tray)).toBeVisible()
    await expect(page.locator(tray)).toBeEmpty()
  }
  await page.getByRole("button", { name: "候補手を見る" }).click()
  const cards = page.locator(".choice")
  await expect(cards).toHaveCount(3)
  for (const [width, height] of [
    [375, 667],
    [360, 740],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(cards.last()).toBeVisible()
    const board = await page.locator("#board").boundingBox()
    expect(board!.width).toBeGreaterThanOrEqual(width * 0.8)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width)
    for (const tray of await page.locator("#surface .tray").all()) {
      const box = await tray.boundingBox()
      expect(box?.x).toBe(board?.x)
      expect(box?.width).toBe(board?.width)
    }
  }
  for (const card of await cards.all()) {
    const pv = card.locator(".pv")
    await expect(pv).toBeHidden()
    await expect(card.locator(".reason")).toBeHidden()
    await card.locator(".move").click()
    await expect(card.locator(".reason")).toBeVisible()
    await expect(pv).toBeVisible()
    const move = await pv.locator("span").first().innerText()
    await expect(card.locator(".play")).toHaveAccessibleName(move + "を指す")
  }
  await expect(page.locator(".pv:visible")).toHaveCount(3)
  await cards.first().locator(".reason").click()
  await expect(page.locator(".pv:visible")).toHaveCount(2)
  await cards.nth(1).locator(".pick").press("Enter")
  await expect(page.locator(".pv:visible")).toHaveCount(1)
  await expect(page.locator("#surface svg")).toHaveCount(0)
  await expect(cards.nth(1).locator(".pick")).toHaveAttribute(
    "aria-expanded",
    "false",
  )
  await cards.nth(1).locator(".play").click()
  await expect(currentMove(page)).toHaveText(/^5手目 ▲/)
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await page.click("#undo")
  await expect(currentMove(page)).toHaveText(/^4手目 △/)
  await expect(page.locator("#turn")).toHaveText("相手の番")
  await page.click("#reset")
  await expect(page.locator("#ply")).toBeVisible()
  await expect(page.locator("#ply")).toHaveValue("3")
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await expect(page.locator("#near b")).toHaveText("△後手")
  await page.getByRole("button", { name: "候補手を見る" }).click()
  await expect(page.locator(".pick")).toHaveCount(3)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
})

test("本譜途中から角交換・成り・持ち駒打ちを試す", async ({ page }) => {
  await page.goto("/?example=opening")
  await page.click("#workspace .home-link")
  await page.click("#study")
  await page.click("#open")
  await page.fill(
    "#input",
    "後手：プレイヤー\n手合割：平手\n手数----指手---------消費時間--\n1 ７六歩(77)\n2 ３四歩(33)\n3 ２六歩(27)\n4 中断",
  )
  await page.click("#load")
  await page.waitForSelector("#modal", { state: "hidden" })
  await page.selectOption("#ply", "2")
  const cell = (s: string) => page.locator('[data-square="' + s + '"]')
  const origin = page.locator(".last-from")
  await expect(origin).toHaveAttribute("data-square", "3c")
  await cell("8h").click()
  await expect(cell("2b")).toHaveClass(/valid/)
  await cell("2b").click()
  await expect(page.locator("#plainPiece")).toHaveText("角行")
  await expect(page.locator("#promotedPiece")).toHaveText("龍馬")
  await page.getByRole("button", { name: "キャンセル" }).click()
  await expect(cell("8h")).toHaveText("角")
  await cell("2b").click()
  await page.getByRole("button", { name: "成らない" }).click()
  await expect(cell("2b")).toHaveText("角")
  await page.click("#undo")
  await expect(cell("8h")).toHaveText("角")
  await cell("8h").click()
  await cell("2b").click()
  await page.getByRole("button", { name: "成る", exact: true }).click()
  await expect(cell("2b")).toHaveText("馬")
  await expect(origin).toHaveAttribute("data-square", "8h")
  await expect(origin).toHaveCSS("background-color", "rgb(255, 159, 67)")
  await flipForTest(page)
  await cell("3a").click()
  await cell("2b").click()
  await expect(cell("2b")).toHaveText("銀")
  await expect(origin).toHaveAttribute("data-square", "3a")
  await expect(page.locator("#near .tray button span")).toHaveText("角")
  await page.click("#near button[data-piece=B]")
  await expect(cell("5e")).toHaveClass(/valid/)
  await cell("5e").click()
  await expect(cell("5e")).toHaveText("角")
  await expect(origin).toHaveCount(0)
  await page.click("#undo")
  await expect(origin).toHaveAttribute("data-square", "3a")
  await page.click("#reset")
  await expect(page.locator("#ply")).toHaveValue("2")
  await expect(cell("8h")).toHaveText("角")
  await page.click("#next")
  await expect(cell("2f")).toHaveText("歩")
  await expect(origin).toHaveAttribute("data-square", "2g")
  await page.click("#first")
  await expect(origin).toHaveCount(0)
})

test("同じ局面で後手の金上がりと角道を開ける手を比較する", async ({ page }) => {
  await page.goto("/?example=opening")
  const review = page.locator("#review")
  const cell = (id: string) => page.locator('[data-square="' + id + '"]')
  await page.getByRole("button", { name: "候補手を見る" }).click()
  await expect(page.locator(".choice")).toHaveCount(3)
  await expect(page.locator("#list")).not.toContainText(/第1候補|応手例|最善手/)
  const heading = review.locator("summary")
  await expect(heading).toContainText(/相手の手.*２六歩/)
  await expect(heading.locator(".rating")).toBeVisible()
  await expect(review).toHaveJSProperty("open", false)
  await cell("4a").click()
  await cell("3b").click()
  await expect(currentMove(page)).toHaveText(/^5手目 ▲/)
  await page.click("#undo")
  await page.getByRole("button", { name: "候補手を見る" }).click()
  await expect(review).toContainText("３二金")
  await expect(review.locator(".rating")).toBeVisible()
  await expect(review).toContainText("守ります")
  await page.click("#undo")
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await cell("3c").click()
  await cell("3d").click()
  await expect(currentMove(page)).toHaveText(/^5手目 ▲/)
  await page.click("#undo")
  await page.getByRole("button", { name: "候補手を見る" }).click()
  await expect(heading).toContainText(/自分の手.*３四歩/)
  await expect(review).toContainText("自分の手")
  await expect(review).toContainText("角交換")
  await expect(review.locator("div")).toHaveCount(2)
  await expect(review.locator("div").first()).toContainText("検討手")
  await expect(review.locator("div").last()).toContainText("３二金")
  const reply = await page.locator(".pick b").first().innerText()
  const points = await review.locator("div b").first().innerText()
  expect(reply).toBe(rate(Number(points.split("　").at(-1))))
  const grades = await review.locator(".rating").allTextContents()
  await flipForTest(page)
  await expect(heading).toContainText(/相手の手.*３四歩/)
  expect(await review.locator(".rating").allTextContents()).toEqual(grades)
  await expect(review.locator("div")).toHaveCount(2)
  await page.click("#reset")
  await page.click("#first")
  await expect(page.locator("#ply")).toHaveValue("0")
  await expect(review).toBeHidden()
})

test("盤面を反転すると表示値と手番が反転し、判定は変わらない", async ({
  page,
}) => {
  await page.goto("/?example=opening")
  await page.getByRole("button", { name: "候補手を見る" }).click()
  const summary = page.locator("#outlook")
  const opponent = page.locator("#opponentRate")
  const review = page.locator("#review")
  await expect(page.locator("#nearSide")).toHaveText("自分")
  await expect(page.locator("#farSide")).toHaveText("相手")
  const bottomLeft = page.locator("#board .cell").nth(72)
  await expect(page.locator("#far b")).toHaveText("▲先手")
  await expect(page.locator("#near b")).toHaveText("△後手")
  await expect(bottomLeft).toHaveAttribute("data-square", "1a")
  await expect(review).toContainText("相手の手", { timeout: 15000 })
  await expect(review).toContainText("着手前後")
  await review.locator("summary").click()
  await expect(summary).toHaveText(/^\d+%$/)
  const before = await summary.innerText()
  const other = await opponent.innerText()
  expect(parseInt(before) + parseInt(other)).toBe(100)
  await expect(page.locator("#nearRate")).toHaveAttribute("aria-current", "true")
  const original = await review.locator(".rating").innerText()
  const changes = async () =>
    (await review.locator("div span").first().innerText())
      .match(/[+-]?\d+/g)!
      .map(Number)
  const scores = async () =>
    page.locator(".pick b").allTextContents()
  const prior = await changes()
  const candidates = await scores()
  expect(candidates[0]).toBe(before)
  expect(candidates[0]).toBe(rate(prior[1]))
  await flipForTest(page)
  await expect(page.locator("#far b")).toHaveText("△後手")
  await expect(page.locator("#near b")).toHaveText("▲先手")
  await expect(bottomLeft).toHaveAttribute("data-square", "9i")
  await expect(page.locator("#turn")).toHaveText("相手の番")
  await expect(review).toContainText("自分の手")
  await expect(summary).toHaveText(other)
  await expect(opponent).toHaveText(before)
  await expect(page.locator("#farRate")).toHaveAttribute("aria-current", "true")
  expect(await review.locator(".rating").innerText()).toBe(original)
  expect(await changes()).toEqual(prior.map((n) => -n || 0))
  expect(await scores()).toEqual(candidates.map((n) => 100 - parseInt(n) + "%"))
  await expect(page.locator(".choice .rating")).toHaveCount(0)
  await expect(page.locator("body")).not.toContainText(" cp")
  const best = await page.locator(".pick").first().getAttribute("data-move")
  await page.locator(".play").nth(2).click()
  await page.getByRole("button", { name: "候補手を見る" }).click()
  await expect(review).toContainText("検討手")
  await expect(review).toContainText("相手の手")
  await review.getByRole("button", { name: /一手戻って/ }).click()
  await expect(page.locator("#ply")).toBeVisible()
  await expect(page.locator("#ply")).toHaveValue("3")
  await page.getByRole("button", { name: "候補手を見る" }).click()
  await expect(page.locator('.pick[aria-expanded="true"]')).toHaveAttribute(
    "data-move",
    best!,
  )
})

test("初回読み込みから解析完了まで盤面と手数操作の位置を保つ", async ({
  page,
}) => {
  let resume!: () => void
  const pending = new Promise<void>((resolve) => {
    resume = resolve
  })
  await page.route(
    "**/api/kif",
    async (route) => {
      await pending
      await route.continue()
    },
    { times: 1 },
  )
  await page.goto("/?example=opening")
  const positions = () =>
    page
      .locator("#board, #record, h1")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect().top),
      )
  const before = await positions()
  await expect(page.locator("#board")).toBeEmpty()
  expect((await page.locator("#board").boundingBox())!.height).toBeGreaterThan(
    300,
  )
  await expect(page.locator("#record")).toHaveJSProperty("inert", true)
  resume()
  await page.getByRole("button", { name: "候補手を見る" }).click()
  await expect(page.locator(".choice")).toHaveCount(3)
  const after = await positions()
  after.forEach((top, i) => expect(Math.abs(top - before[i])).toBeLessThan(1))
})

test("後手で再開しても相手の初手５六歩の意味を確認できる", async ({ page }) => {
  await page.goto("/")
  await page.click("#study")
  await page.click("#open")
  await page.fill("#input", `手合割：平手
先手：Lv11 ひよ音 7級
後手：プレイヤー(R939)
手数----指手---------消費時間--
1 ５六歩(57)
*#定跡手
2 中断`)
  await page.click("#load")
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await page.click("#analyze")
  const review = page.locator("#review")
  await expect(review).toContainText("５五", { timeout: 30000 })
  await expect(review).toContainText("中飛車も選べます")
  await expect(review).not.toContainText("特定できません")
})

for (const name of ["プレイヤー(R939)", "プレイヤー（R939）"]) {
  test(`ぴよ将棋の後手：${name}を自分として中断局面を開く`, async ({ page }) => {
    await page.goto("/")
    await page.click("#study")
    await page.click("#open")
    await page.fill("#input", `手合割：平手
先手：Lv11 ひよ音 7級
後手：${name}
手数----指手---------消費時間--
   1 ５六歩(57)   ( 0:01/00:00:01)
*#定跡手
   2 中断         ( 0:02/00:00:02)
まで1手で中断`)
    await page.click("#load")
    await expect(page.locator("#ply")).toHaveValue("1")
    await expect(page.locator("#mySide")).toHaveValue("w")
    await expect(page.locator("#near b")).toHaveText("△後手")
    await expect(page.locator("#turn")).toHaveText("自分の番")
    await expect(page.locator("#aiReply")).toBeHidden()
    await page.reload()
    await expect(page.locator("#mySide")).toHaveValue("w")
    await page.selectOption("#mySide", "b")
    await page.reload()
    await expect(page.locator("#near b")).toHaveText("▲先手")
    await expect(page.locator("#turn")).toHaveText("相手の番")
  })
}

test("後手プレイヤーを自動判別し、相手番から読み込んでも自動で進めない", async ({ page }) => {
  await page.goto("/")
  await page.click("#study")
  await page.click("#open")
  await page.fill("#input", "先手：Lv20 ピヨ馬\n後手：プレイヤー\n手合割：平手\n手数----指手---------消費時間--\n1 ７六歩(77)\n2 ３四歩(33)\n3 中断")
  await page.click("#load")
  await expect(page.locator("#near b")).toHaveText("△後手")
  await expect(page.locator("#turn")).toHaveText("相手の番")
  await expect(page.locator("#aiReply")).toBeVisible()
  await expect(page.locator("#matta")).toBeDisabled()
  await page.click("#prev")
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await page.click('[data-square="8c"]')
  await page.click('[data-square="8d"]')
  await expect(currentMove(page)).toHaveText(/^3手目 ▲/)
  await page.click("#matta")
  await expect(page.locator("#ply")).toHaveValue("1")
  await expect(page.locator("#undo")).toBeDisabled()
})

test("終盤の例題では盤面の問いや駒の増減を出さず、着手後に手動で評価を確認する", async ({
  page,
}) => {
  await page.goto("/?example=opening")
  await page.click("#analyze")
  await expect(page.locator(".choice")).toHaveCount(3)
  await expect(page.locator(".purpose")).toHaveCount(0)
  await page.click("#workspace .home-link")
  await page.click("#study")
  await page.click("#open")
  await page.click("#debugExamples summary")
  await page.locator("#endgame").click()
  await expect(page.locator("#mySide")).toHaveValue("b")
  await expect(page.locator("#notes")).toBeHidden()
  await expect(page.locator(".choice")).toHaveCount(0)
  for (const id of ["trends", "review"])
    await expect(page.locator("#" + id)).toBeHidden()
  await page.getByRole("button", { name: "５五馬", exact: true }).click()
  await page.getByRole("button", { name: "２八龍", exact: true }).click()
  await expect(currentMove(page)).toHaveText(/^2手目 △/)
  await page.click("#undo")
  await expect(page.locator("#turn")).toHaveText("相手の番")
  await expect(currentMove(page)).toHaveText("1手目 ▲２八馬")
  await expect(page.locator("#review")).toBeHidden()
  await page.click("#analyze")
  await expect(page.locator("#review")).toBeVisible()
  await expect(page.locator("#notes")).toBeHidden()
  await expect(page.locator("#list")).toBeVisible()
})

test("どちらの側も連続で動かし、反転しても手番と履歴が一致する", async ({
  page,
}) => {
  await page.goto("/?example=opening")
  const cell = (square: string) =>
    page.locator('[data-square="' + square + '"]')
  const turn = page.locator("#turn")
  await expect(turn).toHaveText("自分の番")
  await cell("2f").click()
  await expect(cell("2e")).toHaveClass(/valid/)
  await cell("2e").click()
  await expect(cell("2e")).toHaveText("歩")
  await expect(cell("2f")).toHaveClass(/last-from/)
  await expect(turn).toHaveText("自分の番")
  await page.getByRole("button", { name: "候補手を見る" }).click()
  await expect(page.locator("#review summary")).toContainText(
    /相手の手.*２五歩/,
    { timeout: 15000 },
  )
  await expect(page.locator("#review")).not.toContainText("判定保留")
  await expect(page.locator("#trends")).toHaveCount(0)
  await cell("8d").click()
  await cell("8e").click()
  await expect(currentMove(page)).toHaveText(/^6手目 ▲/)
  await page.click("#undo")
  await expect(cell("8d")).toHaveCSS("background-color", "rgb(255, 159, 67)")
  await expect(turn).toHaveText("相手の番")
  await flipForTest(page)
  await cell("8e").click()
  await cell("8f").click()
  await expect(cell("8f")).toHaveText("歩")
  await expect(turn).toHaveText("自分の番")
  await expect(currentMove(page)).toHaveText("6手目 △８六歩")
  await page.click("#undo")
  await expect(cell("8e")).toHaveText("歩")
  await page.click("#reset")
  await expect(cell("2f")).toHaveText("歩")
  await expect(cell("8d")).toHaveText("歩")
  await expect(page.locator("#ply")).toHaveValue("3")
})

test("棋譜の読み込み、移動、着手では形勢だけを自動解析し、候補手は手動で表示する", async ({ page }) => {
  const searches: number[] = []
  page.on("request", (request) => {
    if (!request.url().endsWith("/api/kif")) return
    const { ply, positionOnly, scoreOnly } = request.postDataJSON()
    if (ply !== undefined && !positionOnly && !scoreOnly) searches.push(ply)
  })
  const analyze = page.getByRole("button", { name: "候補手を見る" })
  await page.goto("/?example=opening")
  await expect(analyze).toBeVisible()
  await page.click("#workspace .home-link")
  await page.click("#study")
  await page.click("#open")
  await page.fill("#input", "後手：プレイヤー\n手合割：平手\n手数----指手---------消費時間--\n1 ７六歩(77)\n2 中断")
  await page.click("#load")
  await expect(page.locator("#ply")).toHaveValue("1")
  await page.click("#prev")
  await page.click("#next")
  await page.click("#first")
  await expect(analyze).toBeVisible()
  expect(searches).toEqual([])
  await analyze.click()
  await expect(page.locator(".choice")).toHaveCount(3)
  await page.locator(".play").first().click()
  await expect(analyze).toBeVisible()
  await expect(page.locator("#balance")).toBeVisible()
  await expect(page.locator("#review")).toBeHidden()
  await page.click("#undo")
  await expect(analyze).toBeVisible()
  await expect(page.locator(".choice")).toHaveCount(0)
  expect(searches).toEqual([0])
})

test("終盤の例題も同じ画面で検討し、自分側を変えても局面を維持する", async ({ page }) => {
  await page.goto("/")
  await page.click("#study")
  await page.click("#open")
  await page.click("#debugExamples summary")
  await page.click("#endgame")
  await expect(page.locator("#near b")).toContainText("先手")
  await page.click("#analyze")
  await page.locator(".pick").first().click()
  const card = page.locator(".choice").first()
  await expect(page.locator("#notes")).toBeHidden()
  await expect(card.locator(".purpose")).toHaveCount(0)
  await expect(page.locator(".purpose")).toHaveText(["王手", "王手"])
  await expect(card.locator(".reason")).toContainText("龍")
  await expect(card.locator(".pv")).toBeVisible()
  await card.locator(".play").click()
  await expect(currentMove(page)).toHaveText(/^2手目 △/)
  await page.click("#undo")
  await expect(page.locator("#turn")).toHaveText("相手の番")
  await flipForTest(page)
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await flipForTest(page)
  await expect(currentMove(page)).toHaveText("1手目 ▲２八馬")
  await expect(page.locator("#turn")).toHaveText("相手の番")
})

async function startDojoReply(page: Page) {
  await page.goto("/?example=endgame")
  await expect(page.locator("#near b")).toContainText("先手")
  await expect(page.locator("#aiReply")).toBeHidden()
  await page.click('[data-square="5e"]')
  await page.click('[data-square="4d"]')
}

test("先手着手で自動応手し、一手戻ると手動でAIに任せられる", async ({ page }) => {
  await startDojoReply(page)
  await expect(currentMove(page)).toHaveText("2手目 △９八銀打")
  await expect(page.locator("#board .last-from")).toHaveCount(0)
  await expect(page.locator("#history")).toBeHidden()
  await expect(page.locator("#notes")).toBeHidden()
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await expect(page.locator("#aiReply")).toBeHidden()
  await expect(page.locator(".pick")).toHaveCount(0)
  await expect(page.locator("#review")).toBeHidden()
  await expect(page.locator("#balance")).toBeVisible()
  await page.click("#undo")
  await expect(currentMove(page)).toHaveText("1手目 ▲４四馬")
  await page.click("#analyze")
  await expect(page.locator(".pick").first()).toHaveAttribute("data-move", "S*9h")
  await expect(page.locator("#turn")).toHaveText("相手の番")
  await expect(page.locator("#balance")).toBeVisible()
  await expect(page.locator(".pick b").first()).toBeHidden()
  await page.locator(".pick").first().click()
  await expect(page.locator(".pv").first()).toContainText("９八銀")
  await expect(page.locator("#review")).toBeVisible()
  await expect(page.locator("#list")).not.toContainText(/手で詰/)
  await expect(page.locator("#review")).not.toContainText(/手で詰/)
  await page.click("#aiReply")
  await expect(currentMove(page)).toHaveText("2手目 △９八銀打")
  await expect(page.locator("#notes")).toBeHidden()
  await expect(page.locator("#turn")).toHaveText("自分の番")
})

test("詰みを回避できない手番では候補の読み筋だけを開く", async ({ page }) => {
  await startDojoReply(page)
  await expect(currentMove(page)).toHaveText("2手目 △９八銀打")
  await page.click("#analyze")
  await expect(page.locator(".pv").first()).toBeVisible()
  await expect(page.locator(".pv").first()).toContainText(/９八金.*９八龍/)
  await expect(page.locator(".purpose, .reason")).toHaveCount(0)
  await expect(page.locator("#review")).toBeHidden()
  await expect(page.locator(".play").first()).toBeEnabled()
  await page.click("#undo")
  await expect(currentMove(page)).toHaveText("1手目 ▲４四馬")
  await page.click("#analyze")
  await page.locator(".pick").first().click()
  await expect(page.locator(".reason").first()).toBeVisible()
})

test("自動応手中は手番欄だけに進行を表示し、候補手ボタンの位置を保つ", async ({ page }) => {
  await pauseReplyClock(page)
  await page.goto("/?mode=dojo")
  const analyze = page.locator("#analyze")
  const top = () => analyze.evaluate(el => el.getBoundingClientRect().top + scrollY)
  const initial = await top()
  let resume!: () => void
  const pending = new Promise<void>(resolve => { resume = resolve })
  await page.route("**/api/kif", async route => {
    if (route.request().postDataJSON().scoreOnly || route.request().postDataJSON().positionOnly) return route.continue()
    await pending
    await route.fulfill({ json: { candidates: [{ move: "S*9h" }] } })
  })
  await page.click('[data-square="5e"]')
  await page.click('[data-square="4d"]')
  await expect(page.locator("#turn")).toHaveText("AI思考中…")
  await expect(page.locator("#aiReply")).toBeHidden()
  await expect(analyze).toBeVisible()
  await expect(analyze).toBeDisabled()
  expect(await top()).toBeCloseTo(initial, 0)
  // With the clock still paused after a slow search, no extra delay is allowed.
  await page.clock.runFor(1200)
  resume()
  await expect(currentMove(page)).toHaveText(/^2手目 △/)
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await expect(analyze).toBeEnabled()
  expect(await top()).toBeCloseTo(initial, 0)
  await page.click("#undo")
  await expect(page.locator("#aiReply")).toBeVisible()
  await expect(page.locator("#turn")).toHaveText("相手の番")
})

test("終盤の例題は開始時から戻る操作を無効表示し、着手後も候補手の位置が変わらない", async ({ page }) => {
  await page.goto("/?mode=dojo")
  const title = currentMove(page)
  const buttons = page.locator("#branch button:disabled")
  const top = () => page.locator(".overview h1").evaluate(el => el.getBoundingClientRect().top + scrollY)
  await expect(page.locator("#record")).toBeHidden()
  await expect(title).toHaveText("開始局面")
  await expect(buttons).toHaveCount(3)
  await expect(buttons.first()).toBeVisible()
  const initial = await top()
  await page.click('[data-square="5e"]')
  await page.click('[data-square="4d"]')
  await expect(title).toHaveText(/^2手目 △/)
  await expect(buttons).toHaveCount(0)
  expect(await top()).toBeCloseTo(initial, 0)
  await page.click("#reset")
  await expect(title).toHaveText("開始局面")
  await expect(buttons).toHaveCount(3)
  expect(await top()).toBeCloseTo(initial, 0)
})

test("待ったで自分の着手前に戻り、一手戻るでは相手番で止まる", async ({ page }) => {
  await startDojoReply(page)
  await expect(currentMove(page)).toHaveText(/^2手目 △/)
  await page.click("#matta")
  await expect(currentMove(page)).toHaveText("開始局面")
  await expect(page.locator("#matta")).toBeDisabled()
  await expect(page.locator("#undo")).toBeDisabled()
  await page.click('[data-square="5e"]')
  await page.click('[data-square="4d"]')
  await expect(currentMove(page)).toHaveText(/^2手目 △/)
  await page.click("#undo")
  await expect(page.locator("#aiReply")).toBeEnabled()
  await page.click("#matta")
  await expect(currentMove(page)).toHaveText("開始局面")
  await expect(page.locator("#turn")).toHaveText("自分の番")
})

for (const button of ["undo", "matta"])
test(`AI応手の失敗後に再試行でき、${button}後の応答は捨てる`, async ({ page }) => {
  let attempts = 0
  let resume!: () => void
  const pending = new Promise<void>((resolve) => { resume = resolve })
  await page.route("**/api/kif", async (route) => {
    const input = route.request().postDataJSON()
    if (input.scoreOnly || input.positionOnly || input.ply === undefined) return route.continue()
    if (++attempts === 1)
      return route.fulfill({ status: 500, json: { error: "解析失敗" } })
    await pending
    await route.fulfill({ json: { candidates: [{ move: "S*9h" }] } })
  })
  await startDojoReply(page)
  await expect(page.locator("#replyError")).toContainText("解析失敗")
  await expect(page.locator("#turn")).toHaveText("相手の番")
  await page.click("#aiReply")
  await expect(page.locator("#aiReply")).toBeHidden()
  await expect(page.locator("#turn")).toHaveText("AI思考中…")
  await expect(page.locator("#analyze")).toBeDisabled()
  await expect.poll(() => attempts).toBe(2)
  await page.click("#" + button)
  await expect(currentMove(page)).toHaveText("開始局面")
  const response = page.waitForResponse("**/api/kif")
  resume()
  await (await response).finished()
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await expect(page.locator("#replyError")).toBeEmpty()
  await expect(currentMove(page)).toHaveText("開始局面")
})

test("一手戻って後手を自分で選んでも、次の先手着手で自動応手が再開する", async ({ page }) => {
  await startDojoReply(page)
  await expect(currentMove(page)).toHaveText("2手目 △９八銀打")
  await page.click("#undo")
  await expect(page.locator("#aiReply")).toBeEnabled()
  await page.click("#analyze")
  await page.locator('.choice:has([data-move="8g8h+"]) .play').click()
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await page.click('[data-square="4d"]')
  await page.click('[data-square="8h"]')
  await expect(currentMove(page)).toHaveText(/^4手目 △/)
  await page.click("#undo")
  await expect(currentMove(page)).toHaveText("3手目 ▲８八馬")
  await page.click("#undo")
  await expect(currentMove(page)).toHaveText("2手目 △８八歩成")
  await page.click('[data-square="4d"]')
  await page.click('[data-square="8h"]')
  await expect(currentMove(page)).toHaveText(/^4手目 △/)
  await page.click("#matta")
  await expect(currentMove(page)).toHaveText("2手目 △８八歩成")
  await expect(page.locator("#turn")).toHaveText("自分の番")
})

test("終盤の例題の形勢の理由は要求時だけ調べ、再表示で探索しない", async ({ page }) => {
  test.setTimeout(60000)
  const requests: any[] = []
  page.on("request", request => {
    if (request.url().endsWith("/api/kif")) requests.push(request.postDataJSON())
  })
  await page.goto("/?mode=dojo")
  await expect(page.locator("#whyButton")).toBeEnabled({timeout: 15000})
  await expect(page.locator("#outlook")).toHaveText(/^\d+%$/)
  await expect(page.locator(".choice")).toHaveCount(0)
  expect(requests.some(x => x.outlookMoves || x.otherTurn)).toBe(false)
  await page.click("#whyButton")
  const panel = page.locator("#whyPanel")
  await expect(panel).toContainText("仮に相手が先に指せたら", {timeout: 30000})
  await expect(panel).not.toContainText(/先手|後手/)
  await expect(panel.locator(":scope > b").first()).toHaveText(/^(互角|やや有利|やや不利|(大きく)?(優勢|劣勢))$/)
  await expect(panel.locator(":scope > p")).toHaveCount(1)
  await expect(panel.locator(".whyLine").first()).toBeHidden()
  await panel.getByText("読み筋と着手後の比較").click()
  await expect(panel.locator(".whyLine").first()).toBeVisible()
  await expect(panel.locator("tr").first().locator("th")).toHaveText(["", "自分", "相手"])
  await expect(panel).toContainText("２八龍")
  await expect(panel).toContainText("攻め")
  await expect(panel).toContainText("受け")
  expect(requests.filter(x => x.otherTurn)).toHaveLength(1)
  const count = requests.length
  await page.click("#whyButton")
  await expect(panel).toBeHidden()
  await page.click("#whyButton")
  await expect(panel).toContainText("着手後の比較")
  expect(requests).toHaveLength(count)
  await expect(currentMove(page)).toHaveText("開始局面")
  await page.click("#workspace .home-link")
  await page.click("#study")
  await page.click("#open")
  await page.getByText("デバッグ用", { exact: true }).click()
  await page.click("#demo")
  await expect(panel).toBeHidden()
  await expect(page.locator("#whyButton")).toBeVisible()
})

test("終盤の例題で相手番まで戻しても形勢の理由と点差は自分視点", async ({ page }) => {
  test.setTimeout(60000)
  await page.goto("/?mode=dojo")
  await page.click('[data-square="5e"]')
  // Undo reuses the analysis that produced the automatic reply.
  const analysis = page.waitForResponse(r => r.url().endsWith("/api/kif") &&
    r.request().postDataJSON().otherTurn === false)
  await page.click('[data-square="2h"]')
  await expect(currentMove(page)).toHaveText(/^2手目 △/)
  await page.click("#undo")
  await expect(currentMove(page)).toHaveText(/^1手目 ▲/)
  await page.click("#analyze")
  const { candidates } = await (await analysis).json()
  const selfScore = -candidates[0].score.value
  await page.click("#whyButton")
  const panel = page.locator("#whyPanel")
  await expect(panel).toContainText("仮に自分が先に指せたら", {timeout: 30000})
  await expect(panel).not.toContainText(/先手|後手|相手にとって/)
  await expect(panel.locator(":scope > b").first()).toHaveText(/^(互角|やや有利|やや不利|(大きく)?(優勢|劣勢))$/)
  await expect(panel.locator(":scope > p")).toHaveCount(1)
  await expect(panel.locator(".whyLine").first()).toBeHidden()
  await panel.getByText("読み筋と着手後の比較").click()
  await expect(panel.locator(".whyLine").first()).toBeVisible()
  await expect(page.locator(".pick b").first()).toHaveText(rate(selfScore))
  await expect(page.locator("#farRate")).toHaveAttribute("aria-current", "true")
  const scores = (await panel.locator("b").allTextContents())
    .flatMap(text => text.match(/[+-]?\d+$/) ?? []).map(Number)
  expect(scores).toHaveLength(2)
  const delta = Math.abs(scores[0] - scores[1])
  await expect(panel).toContainText(delta ? "自分にとって" + delta + "点有利" : "この二手の評価は同じ")
})

test("後手のAIが盤上の駒を動かしたら移動元だけがオレンジになる", async ({ page }) => {
  await page.goto("/?mode=dojo")
  await page.route("**/api/kif", async route => {
    if (route.request().postDataJSON().scoreOnly || route.request().postDataJSON().positionOnly) return route.continue()
    await route.fulfill({ json: { candidates: [{ move: "8g8h+" }] } })
  })
  await page.click('[data-square="5e"]')
  await page.click('[data-square="4d"]')
  const origin = page.locator("#board .last-from")
  await expect(origin).toHaveAttribute("data-square", "8g")
  await expect(origin).toHaveCSS("background-color", "rgb(255, 159, 67)")
  await page.click("#undo")
  await expect(origin).toHaveAttribute("data-square", "5e")
})

test("候補手を開く前から形勢を更新し、戻った局面では評価値を再利用する", async ({ page }) => {
  const requests: number[] = []
  await page.route("**/api/kif", async route => {
    const input = route.request().postDataJSON()
    if (!input.scoreOnly) return route.continue()
    requests.push(input.ply)
    await route.fulfill({ json: { score: { type: "cp", value: 170 } } })
  })
  await page.goto("/?example=opening")
  const score = page.locator("#outlook")
  await expect(score).toHaveText("57%")
  await expect(page.locator("#analyze")).toBeVisible()
  await expect(page.locator(".choice")).toHaveCount(0)
  await page.click("#prev")
  await expect(score).toHaveText("43%")
  await page.click("#next")
  await expect(score).toHaveText("57%")
  await expect(page.locator(".choice")).toHaveCount(0)
  expect(requests).toEqual([3, 2])
})

test("棋譜の手番と自分の側は独立し、名前は解析に送信しない", async ({page}) => {
  const payloads: string[] = []
  page.on("request", request => {
    if (request.url().endsWith("/api/kif")) payloads.push(request.postDataJSON().kif)
  })
  await page.goto("/?view=study")
  await expect(page.locator("#mySide")).toHaveValue("b")
  await expect(page.locator("#record")).toBeHidden()
  await expect(page.locator("#dojo")).toHaveCount(0)
  for (const names of ["先手：プレイヤー\n後手：ピヨ馬", "先手：甲\n後手：乙"]) {
    await page.selectOption("#mySide", "w")
    await page.click("#workspace .home-link")
    await page.click("#study")
    await page.click("#open")
    await page.fill("#input", names + "\n手合割：平手\n手数----指手---------消費時間--\n1 ７六歩(77)\n2 中断")
    await page.click("#load")
    await expect(page.locator("#mySide")).toHaveValue("b")
    await expect(page.locator("#aiReply")).toBeVisible()
    await expect(page.locator("#ply")).toHaveValue("1")
    await page.selectOption("#mySide", "w")
    await expect(page.locator("#turn")).toHaveText("自分の番")
    await expect(page.locator("#ply")).toHaveValue("1")
    await expect(page.locator("#aiReply")).toBeHidden()
  }
  expect(payloads.join("")).not.toMatch(/プレイヤー|ピヨ馬|甲|乙/)
})

test("中盤の例題は角換わりの44手目から検討し、待ったで戻れる", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto("/")
  await page.click("#study")
  await page.click("#open")
  await expect(page.locator("#middlegame")).toBeHidden()
  await page.click("#debugExamples summary")
  await expect(page.locator("#debugExamples button")).toHaveText(["序盤の例題", "中盤の例題", "終盤の例題"])
  await page.click("#middlegame")
  await expect(page.locator("#ply")).toHaveValue("44")
  await expect(page.locator("#branchTitle")).toBeHidden()
  await expect(page.locator("#ply option:checked")).toHaveText(/44手目.*８六歩/)
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await expect(page.locator('[data-square="8f"]')).toHaveText("歩")
  await expect(page.locator('.tray [data-piece="B"]')).toHaveCount(2)
  await page.click("#analyze")
  await expect(page.locator(".choice")).toHaveCount(3, { timeout: 15000 })
  await page.locator(".play").first().click()
  await expect(currentMove(page)).toHaveText(/^46手目 △/, { timeout: 15000 })
  await expect(page.locator("#ply")).toBeVisible()
  await page.click("#prev")
  await expect(page.locator("#ply option:checked")).toHaveText(/^45手目/)
  await page.click("#next")
  await expect(page.locator("#ply option:checked")).toHaveText(/^46手目/)
  await page.click("#matta")
  await expect(page.locator("#ply option:checked")).toHaveText(/44手目.*８六歩/)
  await page.click("#prev")
  await expect(page.locator('[data-square="8e"]')).toHaveText("歩")
})

async function pauseReplyClock(page: Page) {
  const start = new Date("2026-01-01T00:00:00Z")
  await page.clock.install({ time: start })
  await page.clock.pauseAt(new Date(start.getTime() + 10000))
}

for (const action of ["reply", "undo", "matta"] as const) {
  test(`即時解析でも応手まで500ms待つ（${action}）`, async ({ page }) => {
    await pauseReplyClock(page)
    let searches = 0
    await page.route("**/api/kif", async (route) => {
      const input = route.request().postDataJSON()
      if (input.ply === undefined || input.positionOnly || input.scoreOnly)
        return route.continue()
      searches++
      await route.fulfill({ json: { candidates: [{ move: "S*9h" }] } })
    })
    await startDojoReply(page)
    await expect.poll(() => searches).toBe(1)
    await page.clock.runFor(499)
    await expect(page.locator("#turn")).toHaveText("AI思考中…")
    await expect(currentMove(page)).toHaveText(/^1手目 ▲/)
    if (action !== "reply") {
      await page.click("#" + action)
      await expect(currentMove(page)).toHaveText("開始局面")
    }
    await page.clock.runFor(1)
    await expect(page.locator("#turn")).toHaveText("自分の番")
    await expect(currentMove(page)).toHaveText(
      action === "reply" ? "2手目 △９八銀打" : "開始局面",
    )
  })
}

for (const terminal of ["mate", "noMoves"] as const) {
  test(`終局の形勢と候補を表示し、通常局面で勝率に戻る（${terminal}）`, async ({ page }) => {
    await page.route("**/api/kif", async (route) => {
      const input = route.request().postDataJSON()
      if (input.ply === undefined || input.positionOnly) return route.continue()
      if (input.ply === 3) {
        const json = input.scoreOnly ? { terminal } : { terminal, candidates: [], trends: [] }
        return route.fulfill({ json })
      }
      return route.fulfill({ json: { score: { type: "cp", value: 0 } } })
    })
    await page.goto("/?example=opening")
    const balance = page.locator("#balance")
    const bar = balance.locator(".bar")
    if (terminal === "mate") {
      await expect(balance).toHaveAttribute("aria-label", /詰まされました/)
      await expect(page.locator("#outlook")).toHaveText("0%")
      await expect(bar).toBeVisible()
    } else {
      await expect(page.locator("#outlook")).toHaveText("合法手なし")
      await expect(bar).toBeHidden()
    }
    await expect(balance).not.toHaveClass(/pending/)
    await page.click("#analyze")
    await expect(page.locator("#list")).toHaveText(
      terminal === "mate" ? "詰みです。" : "合法手がありません。",
    )
    await page.click("#prev")
    await expect(page.locator("#outlook")).toHaveText("50%")
    await expect(bar).toBeVisible()
    await expect(balance).toHaveAttribute("aria-label", /互角/)
  })
}
