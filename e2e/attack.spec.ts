import { onePuzzles } from "../src/shared/tsumeOne.ts"
import { puzzles } from "../src/shared/tsume.ts"
import { fivePuzzles } from "../src/shared/tsumeFive.ts"
import { expect, test } from "./test.ts"

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0
  })
  await page.clock.install()
  await page.goto("/?view=tsume")
  await page.getByRole("button", { name: /タイムアタック/ }).click()
})

test("5手詰めの自動応手、成り、記録と復習", async ({ page }) => {
  const f = page.frameLocator('iframe[data-depth="attack"]')
  await f.locator(".course").filter({ hasText: "5手詰め" }).click()
  await f.locator('#hand [data-from="N*"]').click()
  await f.locator('[data-square="2c"]').click()
  await expect(f.locator('[data-square="2a"]')).toHaveText("玉")
  await f.locator('[data-square="2c"]').click()
  await f.locator('[data-square="3a"]').click()
  await f.locator('#hand [data-from="L*"]').click()
  await f.locator('[data-square="1b"]').click()
  await expect(f.locator("#problemNumber")).toHaveText("1問正解")
  await f.locator("#skip").click()
  await page.clock.fastForward(181000)
  await expect(f.locator(".score")).toContainText("1問正解")
  await expect(f.locator(".history")).toHaveCount(3)
  await page.reload()
  await expect(f.locator(".course").nth(2)).toContainText("自己ベスト　1問")
  await f.locator(".history").click()
  await f.locator(".history").last().click()
  for (let i = 0; i < 5; i++) await f.locator("#forward").click()
  await expect(f.locator('[data-square="1b"]')).toHaveText("香")
})

test("ミックスでは手数を隠し、誤答で次へ進む", async ({ page }) => {
  const f = page.frameLocator('iframe[data-depth="attack"]')
  await f.locator(".course").last().click()
  await expect(f.locator("#title")).toHaveText("全手数ミックス")
  await f.locator('#hand [data-from="G*"]').click()
  await f.locator('[data-square="4b"]').click()
  await expect(f.locator("#notice")).toHaveText("× 不正解")
  await page.clock.fastForward(181000)
  await expect(f.locator(".score")).toContainText("正答率 0%")
  await expect(f.locator(".history")).toHaveCount(2)
})

test("全手数ミックスで全90問を重複なく詰ませられる", async ({ page }) => {
  const f = page.frameLocator('iframe[data-depth="attack"]')
  await f.locator(".course").last().click()
  // 乱数を0に固定すると、残りの先頭から順に出題される。
  const lines = [...onePuzzles, ...puzzles, ...fivePuzzles].map((p) => p.line)
  await f.locator("#puzzle").evaluate((game, lines) => {
    const click = (selector: string) =>
      game.ownerDocument.querySelector<HTMLElement>(selector)!.click()
    for (const [i, line] of lines.entries()) {
      for (let j = 0; j < line.length; j += 2) {
        const usi = line[j]
        const from = usi.slice(0, 2)
        click(
          from.endsWith("*")
            ? `#hand [data-from="${from}"]`
            : `[data-square="${from}"]`,
        )
        click(`[data-square="${usi.slice(2, 4)}"]`)
        if (game.ownerDocument.querySelector("dialog[open]"))
          click(usi.endsWith("+") ? "#plus" : "#plain")
      }
      if (
        game.querySelector("#problemNumber")!.textContent !==
        i + 1 + "問正解"
      )
        throw Error("第" + (i + 1) + "問 " + line.join(" "))
    }
  }, lines)
  await expect(f.locator("#problemNumber")).toHaveText("90問正解")
})

test("中止確認中は計測を止め、続行なら再開し、中止確定なら記録を破棄する", async ({
  page,
}) => {
  const f = page.frameLocator('iframe[data-depth="attack"]')
  await f.locator(".course").first().click()
  await f.locator('#hand [data-from="G*"]').click()
  await f.locator('[data-square="5b"]').click()
  await expect(f.locator("#problemNumber")).toHaveText("1問正解")
  await f.getByRole("button", { name: "中止" }).click()
  const clock = f.locator("#remaining")
  const before = await clock.innerText()
  await expect(f.locator("#confirmAbort")).toBeVisible()
  await page.clock.fastForward(181000)
  await f.getByRole("button", { name: "続ける" }).click()
  await expect(clock).toHaveText(before)
  await expect(f.locator("#problemNumber")).toHaveText("1問正解")
  await page.clock.fastForward(5000)
  await expect(clock).not.toHaveText(before)
  await f.getByRole("button", { name: "中止", exact: true }).click()
  await f.getByRole("button", { name: "中止する" }).click()
  await expect(f.locator(".course").first()).toBeVisible()
  await page.clock.fastForward(181000)
  await page.reload()
  await expect(f.locator(".course").first()).toContainText("自己ベスト　0問")
  await expect(f.locator(".history")).toHaveCount(0)
})

test("別タブにいる間は残り時間と解答時間を止める", async ({ page }) => {
  const f = page.frameLocator('iframe[data-depth="attack"]')
  const clock = f.locator("#remaining")
  const hide = (hidden: boolean) =>
    clock.evaluate((element, value) => {
      const doc = element.ownerDocument
      Object.defineProperty(doc, "hidden", { configurable: true, value })
      doc.dispatchEvent(new Event("visibilitychange"))
    }, hidden)
  await f.locator(".course").first().click()
  await page.clock.fastForward(10000)
  await hide(true)
  const before = await clock.innerText()
  await page.clock.fastForward(200000)
  await expect(clock).toHaveText(before)
  await hide(false)
  await page.clock.fastForward(5000)
  await expect(clock).not.toHaveText(before)
  await f.locator("#skip").click()
  await page.clock.fastForward(180000)
  await expect(
    f.locator(".history").filter({ hasText: "スキップ" }),
  ).toHaveText(/　1[5-9]\.\d秒/)
})

test("ホームへの移動は確認中に計測を止め、続行と中止を選べる", async ({ page }) => {
  const f = page.frameLocator('iframe[data-depth="attack"]')
  await f.locator(".course").last().click()
  await f.locator("#home").click()
  await expect(f.locator("#abortTitle")).toContainText("ホーム")
  await page.clock.fastForward(181000)
  await f.getByText("続ける").click()
  await expect(f.locator("#remaining")).toBeVisible()
  await f.locator("#home").click()
  await f.getByText("中止する", { exact: true }).click()
  await expect(page.locator("#home")).toBeVisible()
  await page.goto("/?tsume=attack")
  await expect(f.locator(".history")).toHaveCount(0)
  await f.locator("[data-home]").click()
  await expect(page.locator("#home")).toBeVisible()
})

test("結果からコース選択またはホームへ戻れる", async ({ page }) => {
  const f = page.frameLocator('iframe[data-depth="attack"]')
  await f.locator(".course").first().click()
  await page.clock.fastForward(181000)
  await f.getByText("コース選択").click()
  await f.locator(".history").first().click()
  await f.locator("[data-home]").click()
  await expect(page.locator("#home")).toBeVisible()
})

test("履歴のうち現在の問題集に存在しない問題だけ復習を無効にする", async ({ page }) => {
  await page.evaluate(() => {
    const date = Date.now()
    const attempts = [999, 0].map((index) => ({
      depth: 1, index, result: "不正解", ms: 1000,
    }))
    localStorage.setItem(
      "shogi-study:attack:v1:" + date,
      JSON.stringify({ mode: 1, date, attempts }),
    )
  })
  await page.reload()
  const f = page.frameLocator('iframe[data-depth="attack"]')
  await f.locator(".history").click()
  await expect(f.locator(".history").filter({ hasText: "第1000問" })).toBeDisabled()
  await f.locator(".history").filter({ hasText: "第1問" }).click()
  await expect(f.locator("#title")).toContainText("第1問")
})
