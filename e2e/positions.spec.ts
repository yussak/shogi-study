import { test, expect } from "./test.ts"

test("移行の応答が消えても再試行で重複せず、別のブラウザから復元・削除できる", async ({ page, browser }) => {
  test.skip(!process.env.E2E_DATABASE_URL, "PostgreSQLを使う場合のみ実行")
  const name = "移行テスト" + Date.now()
  const key = "shogi-study:positions:v1"
  const item = {
    name, side: "w", date: "2025/1/2 12:00:00",
    sfen: "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
  }
  await page.goto("/")
  await page.evaluate(({ key, item }) => localStorage.setItem(key, JSON.stringify([item, item])), { key, item })
  page.on("dialog", dialog => dialog.accept())
  await page.click("#study")
  await page.click("#saved")
  await page.route("**/api/positions/*", async route => {
    const result = await route.fetch()
    expect(result.status()).toBe(204)
    await route.abort()
  }, { times: 1 })
  await page.getByText("ブラウザ内の2件をDBへ移行").click()
  await expect(page.locator("#positions-status")).toContainText("再試行")
  await page.getByText("ブラウザ内の2件をDBへ移行").click()
  await expect(page.locator("#positions-status")).toContainText("共通ユーザー")
  await expect(page.getByText(name)).toHaveCount(2)
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe("[]")

  const other = await browser.newPage()
  try {
    await other.goto("/")
    await other.click("#study")
    await other.click("#saved")
    await expect(other.getByText(name)).toHaveCount(2)
    await other.getByText(name).first().click()
    await expect(other.locator("#mySide")).toHaveValue("w")
    await expect(other.locator("#board .cell").first()).toBeVisible()
    await other.goto("/")
    await other.click("#study")
    await other.click("#saved")
    other.on("dialog", dialog => dialog.accept())
    const remove = other.getByRole("button", { name: name + "を削除" })
    await remove.first().click()
    await expect(remove).toHaveCount(1)
    await remove.click()
    await expect(remove).toHaveCount(0)
  } finally {
    await other.close()
  }
})
