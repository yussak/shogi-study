import { test, expect } from "@playwright/test"

test("ホームの3つの入口が一画面に収まり、検討まで解析を開始しない", async ({
  page,
}) => {
  const requests: string[] = []
  page.on("request", (r) => {
    if (/api\/kif|analysis-v1\.js/.test(r.url())) requests.push(r.url())
  })
  await page.goto("/")
  await expect(page.locator("#home button")).toHaveText([
    "検討する",
    "終盤道場",
    "詰め将棋",
  ])
  await expect(page.locator("#board")).toBeHidden()
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [390, 844],
    [430, 932],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height })
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollHeight <= innerHeight &&
          document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
  }
  await page.click(".tsume-link")
  await page.click("#three-moves")
  const f = page.frameLocator(".practice iframe")
  await f.locator(".archive button").first().click()
  await expect(page).toHaveURL(/problem=1$/)
  await f.locator("[name=file]").first().selectOption("４")
  await page.goBack()
  await expect(f.locator("#catalog")).toBeVisible()
  await page.goBack()
  await expect(page.locator("#tsume-menu")).toBeVisible()
  await page.goBack()
  await expect(page.locator("#home")).toBeVisible()
  expect(requests).toEqual([])
  await page.goForward()
  await page.goForward()
  await page.goForward()
  await expect(f.locator("[name=file]").first()).toHaveValue("４")
})

test("検討中の棋譜と手番をホーム経由で再開する", async ({ page }) => {
  await page.goto("/?example=opening")
  await expect(page.locator("#ply")).toHaveValue("3")
  await page.click("#prev")
  await expect(page.locator("#ply")).toHaveValue("2")
  await page.click("#workspace .home-link")
  await page.click("#study")
  await page.click("#scanOpen")
  await page.click("#scan .home-link")
  await page.click("#resume")
  await expect(page.locator("#ply")).toHaveValue("2")
  await expect(page.locator("#mySide")).toHaveValue("w")
})

test("問題URLから開いても一覧、手数選択、ホームの順で戻れる", async ({
  page,
}) => {
  await page.goto("/?tsume=3&problem=12")
  const f = page.frameLocator(".practice iframe")
  await expect(f.locator("#problemNumber")).toHaveText("第12問")
  await f.locator("#list").click()
  await expect(page).toHaveURL(/\?tsume=3$/)
  await f.locator("[data-action=back]").click()
  await page.click("#selection .home-link")
  await expect(page.locator("#home")).toBeVisible()
})

test("道場で棋譜の途中を起点にし、保存や検討への移動で局面を保つ", async ({ page }) => {
  await page.goto("/")
  await page.click("#dojo")
  await page.click("#open")
  await page.fill("#input", "手合割：平手\n手数----指手---------消費時間--\n1 ７六歩(77)\n2 ３四歩(33)\n3 中断")
  await page.click("#load")
  await expect(page.locator("#ply")).toHaveValue("2")
  await page.click("#prev")
  await expect(page.locator("#ply")).toHaveValue("1")
  const board = page.locator("#board, #near, #far, #turn")
  const before = await board.allTextContents()
  await page.click("#practice-here")
  await expect(page.locator("#mode-title")).toHaveText("終盤道場")
  await expect(page.locator("#record")).toBeHidden()
  expect(await board.allTextContents()).toEqual(before)
  await page.click("#save-position")
  await page.fill("#position-name", "途中の局面")
  await page.click("#save-form .primary")
  await page.click("#switch-mode")
  await expect(page.locator("#mode-title")).toHaveText("検討")
  expect(await board.allTextContents()).toEqual(before)
  await page.goto("/")
  await page.click("#study")
  await page.click("#saved")
  await page.getByText("途中の局面").click()
  await expect(page.locator("#board .cell").first()).toBeVisible()
  expect(await board.allTextContents()).toEqual(before)
  await page.click("#switch-mode")
  await expect(page.locator("#mode-title")).toHaveText("終盤道場")
})

test("道場の編集を取り消して戻り、後手で練習を開始できる", async ({ page }) => {
  await page.goto("/")
  await page.click("#dojo")
  await page.click("#scanOpen")
  await page.keyboard.press("Escape")
  await expect(page.locator("#endgame")).toBeVisible()
  await page.click("#scanOpen")
  await page.selectOption("#editSide", "w")
  await page.click("#startScan")
  await expect(page.locator("#mode-title")).toHaveText("終盤道場")
  await expect(page.locator("#mySide")).toHaveValue("w")
  await expect(page.locator("#turn")).toHaveText("自分の番")
})

test("終盤の成駒と持ち駒を検討へ引き継ぎ、道場でも再開できる", async ({ page }) => {
  await page.goto("/?view=dojo")
  await page.click("#endgame")
  await expect(page.locator('[data-square="5e"]')).toHaveText("馬")
  const board = page.locator("#board, #near, #far, #turn")
  const before = await board.allTextContents()
  await page.click("#switch-mode")
  await expect(page.locator("#mode-title")).toHaveText("検討")
  await expect(page.locator("#surface")).toHaveJSProperty("inert", false)
  expect(await board.allTextContents()).toEqual(before)
  await page.click("#workspace .home-link")
  await page.click("#dojo")
  await page.click("#resume")
  await expect(page.locator("#mode-title")).toHaveText("終盤道場")
  await expect(page.locator("#surface")).toHaveJSProperty("inert", false)
  expect(await board.allTextContents()).toEqual(before)
})
