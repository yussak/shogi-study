import { expect, test } from "@playwright/test"

test("本譜を往復しても同じ局面を再取得せず、変更のないマスと手数一覧を保つ", async ({ page }) => {
  const requests: number[] = []
  page.on("request", request => {
    if (!request.url().endsWith("/api/kif")) return
    const body = request.postDataJSON()
    if (body.positionOnly) requests.push(body.ply)
  })
  await page.goto("/?example=opening")
  await expect(page.locator("#ply")).toHaveValue("3")
  const original = await page.evaluateHandle(() => ({
    cells: Array.from(document.querySelectorAll("#board > button")),
    options: Array.from(document.querySelectorAll("#ply option")),
  }))
  for (const id of ["prev", "next", "prev", "next"]) {
    await page.click("#" + id)
    await expect(page.locator("#ply")).toHaveValue(id === "prev" ? "2" : "3")
    await expect(page.locator('[data-square="2f"]')).toHaveText(id === "prev" ? "" : "歩")
  }
  const reused = await original.evaluate(({ cells, options }) => ({
    cells: cells.filter(c => c.isConnected).length,
    options: options.filter(o => o.isConnected).length,
  }))
  expect.soft(reused.cells).toBeGreaterThanOrEqual(79)
  expect.soft(reused.options).toBe(4)
  expect(requests).toEqual([3, 2])
  await page.selectOption("#mySide", "b")
  await expect(page.locator("#board > button").first()).toHaveAttribute("data-square", "9a")
  await page.click('[data-square="8c"]')
  await expect(page.locator('[data-square="8d"]')).toHaveClass(/valid/)
})

test("ヒントと回答を往復しても詰め将棋の初形を描画し直さない", async ({ page }) => {
  await page.goto("/?view=tsume")
  await page.click("#three-moves")
  const f = page.frameLocator(".practice iframe")
  await f.locator('[data-action="pick#1"]').click()
  const cell = await f.locator("#board > div").first().elementHandle()
  await f.locator('[data-action="hint"]').click()
  await f.locator('[data-action="resume"]').click()
  expect(await cell.evaluate(node => node.isConnected)).toBe(true)
  await f.locator('[data-action="show"]').click()
  await expect(f.locator("#board .active")).toHaveCount(1)
})
