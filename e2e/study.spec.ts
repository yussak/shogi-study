import { test, expect } from "@playwright/test"

test("候補から着手し、本譜の同じ手数に戻る", async ({ page }) => {
  await page.goto("/")
  await expect(page.locator("#ply")).toHaveValue("3")
  await expect(page.locator("#turn")).toHaveText("後手番")
  const cards = page.locator(".choice")
  await expect(cards).toHaveCount(3)
  await cards.nth(1).locator(".pick").click()
  await expect(cards.nth(1).locator(".pick")).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await cards.nth(1).locator(".play").click()
  await expect(page.locator("#turn")).toHaveText("先手番")
  await expect(page.locator("#branch")).toBeVisible()
  await cards.first().locator(".play").click()
  await expect(page.locator("#branchTitle")).toContainText("から 2手")
  await page.click("#undo")
  await expect(page.locator("#branchTitle")).toContainText("から 1手")
  await page.click("#reset")
  await expect(page.locator("#ply")).toBeVisible()
  await expect(page.locator("#ply")).toHaveValue("3")
  await expect(page.locator("#turn")).toHaveText("後手番")
  await expect(page.locator("#near b")).toHaveText("後手")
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
  await cell("8h").click()
  await expect(cell("2b")).toHaveClass(/valid/)
  await cell("2b").click()
  await page.getByRole("button", { name: "成る", exact: true }).click()
  await expect(cell("2b")).toHaveText("馬")
  await cell("3a").click()
  await cell("2b").click()
  await expect(cell("2b")).toHaveText("銀")
  await page.click("#flip")
  await page.click("#near button[data-piece=B]")
  await expect(cell("5e")).toHaveClass(/valid/)
  await cell("5e").click()
  await expect(cell("5e")).toHaveText("角")
  await page.click("#reset")
  await expect(page.locator("#ply")).toHaveValue("2")
  await expect(cell("8h")).toHaveText("角")
  await page.click("#next")
  await expect(cell("2f")).toHaveText("歩")
})
