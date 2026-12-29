import { test, expect } from "@playwright/test"

test("ホームの5つの入口が一画面に収まり、検討まで解析を開始しない", async ({
  page,
}) => {
  const requests: string[] = []
  page.on("request", (r) => {
    if (/api\/kif|analysis-v1\.js/.test(r.url())) requests.push(r.url())
  })
  await page.goto("/")
  await expect(page.locator("#home button")).toHaveText([
    "検討する",
    "棋譜読み込み",
    "盤面編集",
    "詰め将棋",
    "終盤道場",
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
  await page.click("#scanOpen")
  await page.click("#scan .home-link")
  await page.click("#study")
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
