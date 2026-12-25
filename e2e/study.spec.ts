import { test, expect, type Page } from "@playwright/test"

// 手動反転は非表示。残している反転処理のみ直接検証する。
async function flipForTest(page: Page) {
  await expect(page.locator("#flip")).toBeHidden()
  await page.locator("#flip").dispatchEvent("click")
}

test("候補から着手し、本譜の同じ手数に戻る", async ({ page }) => {
  await page.goto("/")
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
    await expect(cards.last()).toBeInViewport({ ratio: 1 })
    const board = await page.locator("#board").boundingBox()
    expect(board!.width).toBeGreaterThanOrEqual(width * 0.8)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width)
    for (const tray of await page.locator(".tray").all()) {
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
  await expect(page.locator("#turn")).toHaveText("相手の番")
  await expect(page.locator("#branch")).toBeVisible()
  await page.getByRole("button", { name: "候補手を見る" }).click()
  await cards.first().locator(".play").click()
  await expect(page.locator("#branchTitle")).toContainText("から 2手")
  await page.click("#undo")
  await expect(page.locator("#branchTitle")).toContainText("から 1手")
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
  await page.goto("/")
  await page.click("#open")
  await page.fill(
    "#input",
    "手合割：平手\n手数----指手---------消費時間--\n1 ７六歩(77)\n2 ３四歩(33)\n3 ２六歩(27)\n4 中断",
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
  await cell("3a").click()
  await cell("2b").click()
  await expect(cell("2b")).toHaveText("銀")
  await flipForTest(page)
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
  await page.goto("/")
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
  await page.getByRole("button", { name: "候補手を見る" }).click()
  await expect(review).toContainText("３二金")
  await expect(review.locator(".rating")).toBeVisible()
  await expect(review).toContainText("守ります")
  await page.click("#undo")
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await cell("3c").click()
  await cell("3d").click()
  await page.getByRole("button", { name: "候補手を見る" }).click()
  await expect(heading).toContainText(/自分の手.*３四歩/)
  await expect(review).toContainText("自分の手")
  await expect(review).toContainText("角交換")
  await expect(review.locator("div")).toHaveCount(2)
  await expect(review.locator("div").first()).toContainText("検討手")
  await expect(review.locator("div").last()).toContainText("３二金")
  const reply = await page.locator(".pick b").first().innerText()
  const points = await review.locator("div b").first().innerText()
  expect(points.split("　").at(-1)).toBe(reply)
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
  await page.goto("/")
  await page.getByRole("button", { name: "候補手を見る" }).click()
  const summary = page.locator("#outlook")
  const review = page.locator("#review")
  await expect(page.locator("#nearSide")).toHaveText("自分")
  await expect(page.locator("#farSide")).toHaveText("相手")
  const bottomLeft = page.locator("#board .cell").nth(72)
  await expect(page.locator("#far b")).toHaveText("▲先手")
  await expect(page.locator("#near b")).toHaveText("△後手")
  await expect(bottomLeft).toHaveAttribute("data-square", "1a")
  await expect(review).toContainText("相手の手")
  await expect(review).toContainText("着手前後")
  await review.locator("summary").click()
  const value = async () =>
    Number((await summary.innerText()).match(/（([+-]?\d+)）/)?.[1])
  const before = await value()
  const original = await review.locator(".rating").innerText()
  const changes = async () =>
    (await review.locator("div span").first().innerText())
      .match(/[+-]?\d+/g)!
      .map(Number)
  const scores = async () =>
    (await page.locator(".pick b").allTextContents()).map(Number)
  const prior = await changes()
  const candidates = await scores()
  expect(prior[1]).toBe(before)
  expect(candidates[0]).toBe(before)
  await flipForTest(page)
  await expect(page.locator("#far b")).toHaveText("△後手")
  await expect(page.locator("#near b")).toHaveText("▲先手")
  await expect(bottomLeft).toHaveAttribute("data-square", "9i")
  await expect(page.locator("#turn")).toHaveText("相手の番")
  await expect(review).toContainText("自分の手")
  expect(before + (await value())).toBe(0)
  expect(await review.locator(".rating").innerText()).toBe(original)
  expect(await changes()).toEqual(prior.map((n) => -n || 0))
  expect(await scores()).toEqual(candidates.map((n) => -n || 0))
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
  await page.goto("/")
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

test("盤面解説は反転で変わらず、局面移動で更新される", async ({ page }) => {
  await page.goto("/")
  const notes = page.locator("#notes")
  await expect(notes).toContainText("先手は飛車先を２六まで")
  await expect(page.locator("#trends")).toBeHidden()
  await page.click("#analyze")
  await expect(notes).toContainText("評価差")
  const text = await notes.innerText()
  await flipForTest(page)
  expect(await notes.innerText()).toBe(text)
  await page.locator("#first").click()
  await expect(notes).toContainText("先手番")
  await expect(page.locator("#trends")).toBeHidden()
  await expect(notes).not.toContainText("２六まで")
  await page.locator("#notes > summary").click()
  await expect(page.locator("#point")).toBeHidden()
})

test("終盤道場では盤面の問いや駒の増減を出さず、着手後に手動で評価を確認する", async ({
  page,
}) => {
  await page.goto("/")
  await page.click("#analyze")
  await expect(page.locator(".purpose")).toHaveText([
    "飛車先を受ける",
    "角道を開く",
    "飛車先を伸ばす",
  ])
  await page.locator("#open").click()
  await page.locator("#endgame").click()
  await expect(page.locator("#dojo")).toHaveAttribute("aria-pressed", "true")
  await expect(page.locator("#notes")).toBeHidden()
  await expect(page.locator(".choice")).toHaveCount(0)
  for (const id of ["balance", "trends", "review"])
    await expect(page.locator("#" + id)).toBeHidden()
  await page.getByRole("button", { name: "５五馬", exact: true }).click()
  await page.getByRole("button", { name: "２八龍", exact: true }).click()
  await expect(page.locator("#branchTitle")).toHaveText(/^2 △/)
  await page.click("#undo")
  await expect(page.locator("#turn")).toHaveText("相手の番")
  await expect(page.locator("#branchTitle")).toHaveText("1 ▲２八馬")
  await expect(page.locator("#review")).toBeHidden()
  await page.click("#analyze")
  await expect(page.locator("#review")).toBeVisible()
  await expect(page.locator("#notes")).toBeHidden()
  await expect(page.locator("#list")).toBeVisible()
})

test("どちらの側も連続で動かし、反転しても手番と履歴が一致する", async ({
  page,
}) => {
  await page.goto("/")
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
  await expect(page.locator("#trends")).toBeVisible()
  await cell("8d").click()
  await cell("8e").click()
  await expect(turn).toHaveText("相手の番")
  await flipForTest(page)
  await cell("8e").click()
  await cell("8f").click()
  await expect(cell("8f")).toHaveText("歩")
  await expect(turn).toHaveText("自分の番")
  await expect(page.locator("#history")).toContainText(/２五歩.*８五歩.*８六歩/)
  await page.click("#undo")
  await expect(cell("8e")).toHaveText("歩")
  await page.click("#reset")
  await expect(cell("2f")).toHaveText("歩")
  await expect(cell("8d")).toHaveText("歩")
  await expect(page.locator("#ply")).toHaveValue("3")
})

test("棋譜の読み込み、移動、着手では探索せず、ボタンを押した局面だけ表示する", async ({ page }) => {
  const searches: number[] = []
  page.on("request", (request) => {
    if (!request.url().endsWith("/api/kif")) return
    const { ply, positionOnly } = request.postDataJSON()
    if (ply !== undefined && !positionOnly) searches.push(ply)
  })
  const analyze = page.getByRole("button", { name: "候補手を見る" })
  await page.goto("/")
  await expect(analyze).toBeVisible()
  await page.click("#open")
  await page.fill("#input", "手合割：平手\n手数----指手---------消費時間--\n1 ７六歩(77)\n2 中断")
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
  await expect(page.locator("#balance")).toBeHidden()
  await expect(page.locator("#review")).toBeHidden()
  await page.click("#undo")
  await expect(analyze).toBeVisible()
  await expect(page.locator(".choice")).toHaveCount(0)
  expect(searches).toEqual([0])
})

test("終盤道場は先手視点で、対局と別々に検討位置を保持する", async ({ page }) => {
  await page.goto("/")
  await page.click("#prev")
  await expect(page.locator("#ply")).toHaveValue("2")
  await page.click("#dojo")
  await expect(page.locator("#flip")).toBeHidden()
  await expect(page.locator("#near b")).toContainText("先手")
  await page.click("#analyze")
  await page.locator(".pick").first().click()
  const card = page.locator(".choice").first()
  await expect(page.locator("#notes")).toBeHidden()
  await expect(card.locator(".reason")).toContainText("龍")
  await expect(card.locator(".pv")).toBeVisible()
  await card.locator(".play").click()
  await expect(page.locator("#branchTitle")).toHaveText(/^2 △/)
  await page.click("#undo")
  await expect(page.locator("#turn")).toHaveText("相手の番")
  await page.click("#game")
  await expect(page.locator("#notes")).toBeVisible()
  await expect(page.locator("#ply")).toHaveValue("2")
  await expect(page.locator("#flip")).toBeHidden()
  await page.click("#dojo")
  await expect(page.locator("#branchTitle")).toHaveText("1 ▲２八馬")
  await expect(page.locator("#turn")).toHaveText("相手の番")
})

async function startDojoReply(page: Page) {
  await page.goto("/")
  await expect(page.locator("#ply")).toHaveValue("3")
  await expect(page.locator("#aiReply")).toBeHidden()
  await page.click("#dojo")
  await expect(page.locator("#near b")).toContainText("先手")
  await expect(page.locator("#aiReply")).toBeHidden()
  await page.click('[data-square="5e"]')
  await page.click('[data-square="4d"]')
}

test("先手着手で自動応手し、一手戻ると手動でAIに任せられる", async ({ page }) => {
  await startDojoReply(page)
  await expect(page.locator("#branchTitle")).toHaveText("2 △９八銀打")
  await expect(page.locator("#history")).toBeHidden()
  await expect(page.locator("#notes")).toBeHidden()
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await expect(page.locator("#aiReply")).toBeHidden()
  await expect(page.locator(".pick")).toHaveCount(0)
  await expect(page.locator("#review")).toBeHidden()
  await expect(page.locator("#balance")).toBeHidden()
  await page.click("#undo")
  await expect(page.locator("#branchTitle")).toHaveText("1 ▲４四馬")
  await page.click("#analyze")
  await expect(page.locator(".pick").first()).toHaveAttribute("data-move", "S*9h")
  await expect(page.locator("#turn")).toHaveText("相手の番")
  await expect(page.locator("#balance")).toBeHidden()
  await expect(page.locator(".pick b").first()).toBeHidden()
  await page.locator(".pick").first().click()
  await expect(page.locator(".pv").first()).toContainText("９八銀")
  await expect(page.locator("#review")).toBeVisible()
  await expect(page.locator("#list")).not.toContainText(/手で詰/)
  await expect(page.locator("#review")).not.toContainText(/手で詰/)
  await page.click("#aiReply")
  await expect(page.locator("#branchTitle")).toHaveText("2 △９八銀打")
  await expect(page.locator("#notes")).toBeHidden()
  await expect(page.locator("#turn")).toHaveText("自分の番")
})

test("詰みを回避できない手番では候補の読み筋だけを開く", async ({ page }) => {
  await startDojoReply(page)
  await expect(page.locator("#branchTitle")).toHaveText("2 △９八銀打")
  await page.click("#analyze")
  await expect(page.locator(".pv").first()).toBeVisible()
  await expect(page.locator(".pv").first()).toContainText(/９八金.*９八龍/)
  await expect(page.locator(".purpose, .reason")).toHaveCount(0)
  await expect(page.locator("#review")).toBeHidden()
  await expect(page.locator(".play").first()).toBeEnabled()
  await page.click("#undo")
  await expect(page.locator("#branchTitle")).toHaveText("1 ▲４四馬")
  await page.click("#analyze")
  await page.locator(".pick").first().click()
  await expect(page.locator(".reason").first()).toBeVisible()
})

test("AI応手の失敗後に再試行でき、一手戻った後の応答は捨てる", async ({ page }) => {
  let attempts = 0
  let resume!: () => void
  const pending = new Promise<void>((resolve) => { resume = resolve })
  await page.route("**/api/kif", async (route) => {
    const input = route.request().postDataJSON()
    if (input.positionOnly || input.ply === undefined) return route.continue()
    if (++attempts === 1)
      return route.fulfill({ status: 500, json: { error: "解析失敗" } })
    await pending
    await route.fulfill({ json: { candidates: [{ move: "S*9h" }] } })
  })
  await startDojoReply(page)
  await expect(page.locator("#replyError")).toContainText("解析失敗")
  await expect(page.locator("#turn")).toHaveText("相手の番")
  await page.click("#aiReply")
  await expect(page.locator("#aiReply")).toBeDisabled()
  await expect.poll(() => attempts).toBe(2)
  await page.click("#undo")
  await expect(page.locator("#branch")).toBeHidden()
  const response = page.waitForResponse("**/api/kif")
  resume()
  await (await response).finished()
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await expect(page.locator("#replyError")).toBeEmpty()
  await expect(page.locator("#branch")).toBeHidden()
})

test("一手戻って後手を自分で選んでも、次の先手着手で自動応手が再開する", async ({ page }) => {
  await startDojoReply(page)
  await expect(page.locator("#branchTitle")).toHaveText("2 △９八銀打")
  await page.click("#undo")
  await expect(page.locator("#aiReply")).toBeEnabled()
  await page.click("#analyze")
  await page.locator('.choice:has([data-move="8g8h+"]) .play').click()
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await page.click('[data-square="4d"]')
  await page.click('[data-square="8h"]')
  await expect(page.locator("#branchTitle")).toHaveText(/^4 △/)
  await page.click("#undo")
  await expect(page.locator("#branchTitle")).toHaveText("3 ▲８八馬")
  await page.click("#undo")
  await expect(page.locator("#branchTitle")).toHaveText("2 △８八歩成")
  await expect(page.locator("#turn")).toHaveText("自分の番")
})

test("終盤道場の形勢の理由は要求時だけ調べ、再表示で探索しない", async ({ page }) => {
  test.setTimeout(60000)
  const requests: any[] = []
  page.on("request", request => {
    if (request.url().endsWith("/api/kif")) requests.push(request.postDataJSON())
  })
  await page.goto("/?mode=dojo")
  await expect(page.locator("#whyButton")).toBeHidden()
  await page.click("#analyze")
  await expect(page.locator("#whyButton")).toBeVisible()
  expect(requests.some(x => x.outlookMoves || x.otherTurn)).toBe(false)
  await page.click("#whyButton")
  const panel = page.locator("#whyPanel")
  await expect(panel).toContainText("仮に相手が先に指せたら", {timeout: 30000})
  await expect(panel).not.toContainText(/先手|後手/)
  await expect(panel).not.toContainText(await page.innerText("#outlook"))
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
  await expect(page.locator("#branch")).toBeHidden()
  await page.click("#game")
  await expect(page.locator("#game")).toHaveAttribute("aria-pressed", "true")
  await expect(panel).toBeHidden()
  await expect(page.locator("#whyButton")).toBeHidden()
})

test("終盤道場で相手番まで戻しても形勢の理由と点差は自分視点", async ({ page }) => {
  test.setTimeout(60000)
  await page.goto("/?mode=dojo")
  await page.click('[data-square="5e"]')
  // Undo reuses the analysis that produced the automatic reply.
  const analysis = page.waitForResponse(r => r.url().endsWith("/api/kif") &&
    r.request().postDataJSON().otherTurn === false)
  await page.click('[data-square="2h"]')
  await expect(page.locator("#branchTitle")).toHaveText(/^2 △/)
  await page.click("#undo")
  await expect(page.locator("#branchTitle")).toHaveText(/^1 ▲/)
  await page.click("#analyze")
  const { candidates } = await (await analysis).json()
  const selfScore = -candidates[0].score.value
  await page.click("#whyButton")
  const panel = page.locator("#whyPanel")
  await expect(panel).toContainText("仮に自分が先に指せたら", {timeout: 30000})
  await expect(panel).not.toContainText(/先手|後手|相手にとって/)
  await expect(panel).not.toContainText(await page.innerText("#outlook"))
  await expect(panel.locator(":scope > p")).toHaveCount(1)
  await expect(panel.locator(".whyLine").first()).toBeHidden()
  await panel.getByText("読み筋と着手後の比較").click()
  await expect(panel.locator(".whyLine").first()).toBeVisible()
  const signed = (n: number) => (n > 0 ? "+" : "") + n
  await expect(page.locator("#outlook")).toContainText("（" + signed(selfScore) + "）")
  const scores = (await panel.locator("b").allTextContents())
    .flatMap(text => text.match(/[+-]?\d+$/) ?? []).map(Number)
  expect(scores).toHaveLength(2)
  const delta = Math.abs(scores[0] - scores[1])
  await expect(panel).toContainText(delta ? "自分にとって" + delta + "点有利" : "この二手の評価は同じ")
})
