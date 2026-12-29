import { expect, test } from "@playwright/test"

const kif = `後手の持駒：銀
  ９ ８ ７ ６ ５ ４ ３ ２ １
+---------------------------+
| ・ ・ ・ ・ ・ ・v金 ・v玉|一
| ・ ・ ・ ・ ・ ・ ・v歩 ・|二
| ・ ・ ・ ・ ・ ・ 銀 ・v歩|三
| ・ ・ ・ ・ ・ ・ ・ ・ ・|四
| ・ ・ ・ ・ ・ ・ ・ ・ ・|五
| ・v金 ・ ・ ・ ・ ・ ・ ・|六
|v歩 ・ ・ ・ ・ ・ ・ ・ ・|七
| ・ 玉 ・ ・ ・ ・ ・ 馬 ・|八
| ・ ・ ・ ・ ・ ・ ・ ・ ・|九
+---------------------------+
先手の持駒：飛 金 歩
先手番
手数----指手---------消費時間--`

test("６一飛打と７一・８一を元の盤を変えず比較し、選び直しで再探索しない", async ({
  page,
}) => {
  test.setTimeout(60000)
  await page.goto("/")
  await page.click("#study")
  await page.click("#open")
  await page.fill("#input", kif)
  await page.click("#load")
  await expect(page.locator('#near [data-piece="R"]')).toBeVisible()
  const searches: string[][] = []
  // Pin only the candidate list. The actual replies are searched by the engine.
  await page.route("**/api/kif", async (route) => {
    const req = route.request().postDataJSON()
    if (req.compareLines || req.scoreOnly || req.positionOnly) return route.continue()
    searches.push(req.variation)
    if (req.variation.length) return route.continue()
    const candidates = [
      ["R*6a", "☗６一飛"],
      ["3c2b+", "☗２二銀成"],
      ["3c2b", "☗２二銀不成"],
    ].map(([move, text], i) => ({
      move,
      notation: [text],
      pv: [move],
      rank: i + 1,
      score: { type: "cp", value: 170 - i },
      reason: "金を狙う",
    }))
    await route.fulfill({ json: { candidates, trends: [] } })
  })
  await page.click("#analyze")
  await page.locator(".pick").first().click()
  const before = await page.locator("#surface").innerHTML()
  await page.locator(".compareOpen").first().click()
  const square = (s: string) =>
    page.locator('#compareBoard [data-square="' + s + '"]')
  await square("7a").click()
  await square("8a").click()
  expect(searches).toHaveLength(1)
  await page.click("#compareRun")
  const panel = page.locator("#compareResults")
  await expect(panel).toContainText("３一の金", { timeout: 35000 })
  await expect(panel).toContainText("８六の金")
  await expect(panel.locator("section")).toHaveCount(3)
  expect(searches).toEqual([[], ["R*6a"], ["R*7a"], ["R*8a"]])
  await page.click("#compareAgain")
  await square("8a").click()
  await page.click("#compareRun")
  await expect(panel.locator("section")).toHaveCount(2)
  expect(searches).toHaveLength(4)
  await page.click("#compareClose")
  expect(await page.locator("#surface").innerHTML()).toBe(before)
  await expect(page.locator("#undo")).toBeDisabled()
  await page.locator(".pick").nth(1).click()
  await page.locator(".compareOpen").nth(1).click()
  await expect(page.locator("#compareTitle")).toContainText("２二銀成")
  await square("2b").click()
  await page.getByRole("button", { name: "成らない" }).click()
  await expect(page.locator('[data-option="3c2b"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await page.locator('[data-option="R*6a"]').click()
  await expect(page.locator("#compareRun")).toHaveText("3手を比較する")
  await page.click("#compareClose")
  expect(searches).toHaveLength(4)
})

test("後手の候補を比較、失敗から再試行しても着手しない", async ({ page }) => {
  await page.goto("/?example=opening")
  await page.click("#analyze")
  await page.locator(".pick").first().click()
  await page.locator(".compareOpen").first().click()
  await page.locator('#compareChoices [aria-pressed="false"]').first().click()
  await page.route(
    "**/api/kif",
    (route) => route.fulfill({ status: 503, json: { error: "解析エラー" } }),
    { times: 1 },
  )
  await page.click("#compareRun")
  await expect(page.locator("#compareStatus")).toContainText("解析エラー")
  await page.click("#compareRun")
  await expect(page.locator("#compareResults section")).toHaveCount(2, {
    timeout: 20000,
  })
  await page.keyboard.press("Escape")
  await expect(page.locator("#compareDialog")).toBeHidden()
  await expect(page.locator("#undo")).toBeDisabled()
})
