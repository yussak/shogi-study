import { test, expect } from "@playwright/test"

test("候補から着手し、本譜の同じ手数に戻る", async ({ page }) => {
  await page.goto("/")
  await expect(page.locator("#ply")).toHaveValue("3")
  await expect(page.locator("#turn")).toHaveText("自分の番")
  for (const tray of ["#near .tray", "#far .tray"]) {
    await expect(page.locator(tray)).toBeVisible()
    await expect(page.locator(tray)).toBeEmpty()
  }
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
  await cards.first().locator(".play").click()
  await expect(page.locator("#branchTitle")).toContainText("から 2手")
  await page.click("#undo")
  await expect(page.locator("#branchTitle")).toContainText("から 1手")
  await page.click("#reset")
  await expect(page.locator("#ply")).toBeVisible()
  await expect(page.locator("#ply")).toHaveValue("3")
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await expect(page.locator("#near b")).toHaveText("△後手")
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
  await page.click("#flip")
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
  await expect(page.locator(".choice")).toHaveCount(3)
  await expect(page.locator("#list")).not.toContainText(/第1候補|応手例|最善手/)
  const heading = review.locator("summary")
  await expect(heading).toContainText(/相手の手.*２六歩/)
  await expect(heading.locator(".rating")).toBeVisible()
  await expect(review).toHaveJSProperty("open", false)
  await cell("4a").click()
  await cell("3b").click()
  await expect(review).toContainText("３二金")
  await expect(review.locator(".rating")).toBeVisible()
  await expect(review).toContainText("守ります")
  await page.click("#undo")
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await cell("3c").click()
  await cell("3d").click()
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
  await page.click("#flip")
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
  await page.click("#flip")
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
  await expect(review).toContainText("検討手")
  await expect(review).toContainText("相手の手")
  await review.getByRole("button", { name: /一手戻って/ }).click()
  await expect(page.locator("#ply")).toBeVisible()
  await expect(page.locator("#ply")).toHaveValue("3")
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
  await expect(page.locator(".choice")).toHaveCount(3)
  const after = await positions()
  after.forEach((top, i) => expect(Math.abs(top - before[i])).toBeLessThan(1))
})

test("盤面解説は反転で変わらず、局面移動で更新される", async ({ page }) => {
  await page.goto("/")
  const notes = page.locator("#notes")
  await expect(notes).toContainText("先手は飛車先を２六まで")
  await expect(notes).toContainText("評価差")
  const text = await notes.innerText()
  await page.locator("#flip").click()
  expect(await notes.innerText()).toBe(text)
  await page.locator("#first").click()
  await expect(notes).toContainText("先手番")
  await expect(notes).not.toContainText("２六まで")
  await page.locator("#notes > summary").click()
  await expect(page.locator("#point")).toBeHidden()
})

test("候補を隠して終盤の例題を考え、着手後に評価を確認する", async ({
  page,
}) => {
  await page.goto("/")
  await expect(page.locator(".purpose")).toHaveText([
    "飛車先を受ける",
    "角道を開く",
    "飛車先を伸ばす",
  ])
  await page.locator("#think").click()
  await page.locator("#open").click()
  await page.locator("#endgame").click()
  await expect(page.locator("#question")).toContainText("王手")
  await expect(page.locator(".choice")).toHaveCount(3)
  for (const id of ["balance", "trends", "list", "review"])
    await expect(page.locator("#" + id)).toBeHidden()
  await page.getByRole("button", { name: "５五馬", exact: true }).click()
  await page.getByRole("button", { name: "２八龍", exact: true }).click()
  await expect(page.locator("#review")).toBeVisible()
  await expect(page.locator("#list")).toBeVisible()
})
