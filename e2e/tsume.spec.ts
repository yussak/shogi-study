import { test, expect, type Page } from "@playwright/test"

test.use({ hasTouch: true, timezoneId: "Asia/Tokyo" })
async function openArchive(page: Page) {
  await page.goto("/?example=opening")
  await page.getByRole("button", { name: "詰め将棋" }).click()
  await page.locator("#three-moves").click()
  const f = page.frameLocator(".practice iframe")
  await expect(f.locator("#catalog")).toBeVisible()
  await expect(f.locator("#puzzle")).toBeHidden()
  await expect(f.locator("#clock")).toHaveCount(0)
  await f.locator("[data-action=daily]").click()
  return f
}
async function openPuzzle(page: Page) {
  const f = await openArchive(page)
  await f.locator('[aria-current="date"]').click()
  await expect(f.locator("#board > div")).toHaveCount(81)
  return f
}
async function answer(page: Page, line: string[]) {
  const f = page.frameLocator(".practice iframe")
  for (const [i, s] of line.entries()) {
    const row = f.locator(".move").nth(i)
    const same = s[0] === "同"
    await row.locator("[name=file]").selectOption(s[0])
    if (!same) await row.locator("[name=rank]").selectOption(s[1])
    await row.locator("[name=piece]").selectOption(s[same ? 1 : 2])
    await row.locator("[name=suffix]").selectOption(s.slice(same ? 2 : 3))
  }
  await f.locator("[data-action=submit]").click()
}
test("固定盤で誤答を修正し、明示操作で解答を開く", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-27T10:00:00+09:00"))
  const f = await openPuzzle(page)
  const white = f.locator("#whiteHand")
  const black = f.locator("#hand")
  await expect(white).toHaveAccessibleName("後手の持ち駒")
  await expect(white).not.toContainText("持ち駒")
  await expect(black).toHaveAccessibleName("先手の持ち駒")
  await expect(black).not.toContainText("持ち駒")
  await expect(white.locator(".stock")).toHaveText([
    "飛",
    "角",
    "金2",
    "銀4",
    "桂4",
    "香4",
    "歩18",
  ])
  await expect(black.locator(".stock")).toHaveText("金")
  await expect(page.locator("header .tsume-link")).toBeVisible()
  const initial = await f.locator("#diagram").innerHTML()
  await f.locator("#board .piece").first().click()
  await f.locator("#hand .piece").tap()
  await page.keyboard.press("ArrowRight")
  await f.getByText("回答する").click()
  await expect(f.locator("#feedback")).toContainText("入力")
  await answer(page, ["４一龍", "同玉", "３二金打"])
  await expect(f.locator("#feedback")).toContainText("不正解")
  await expect(f.locator(".steps,aside,.active")).toHaveCount(0)
  await expect(f.locator("[name=file]").last()).toHaveValue("３")
  expect(await f.locator("#diagram").innerHTML()).toBe(initial)
  await f.locator("[name=file]").last().selectOption("４")
  await f.getByText("再回答する").click()
  await expect(f.locator("#feedback")).toHaveText("正解です！")
  await expect(f.locator(".result")).toContainText("自力正解")
  await expect(f.locator(".steps")).toHaveCount(0)
  await f.getByText("解答を見る").click()
  await f.locator(".steps button").last().click()
  await expect(white.locator(".stock").first()).toHaveText("飛2")
  await expect(black).toHaveText("")
  await expect(black).toBeVisible()
  await f.getByText("失敗例").click()
  await expect(f.locator(".steps button")).toHaveCount(3)
  await f.getByText("初形").click()
  expect(await f.locator("#diagram").innerHTML()).toBe(initial)
  await page.locator("#study").click()
  await expect(page.locator("#ply")).toHaveValue("3")
  await expect(page.locator("#scanOpen")).toBeVisible()
})
test("ヒント利用と閲覧を日付別に保存し、解き直しで書き換えない", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-27T23:59:00+09:00"))
  const f = await openPuzzle(page)
  await answer(page, ["４一龍", "同玉", "１二金"])
  for (let i = 0; i < 3; i++) await f.locator("[data-action=hint]").click()
  await expect(f.locator("aside").last()).toContainText("2 手")
  await openPuzzle(page)
  await answer(page, ["４一龍", "４一玉", "４二金"])
  await expect(f.locator(".result")).toContainText("ヒントあり正解")
  await page.clock.setFixedTime(new Date("2026-12-28T00:01:00+09:00"))
  await openPuzzle(page)
  await expect(f.locator("#progress")).toContainText("2026年12月28日")
  await f.getByText("解答を見る").click()
  await f.getByText("もう一度").click()
  await answer(page, ["１二銀", "同銀", "３一飛成"])
  await expect(f.locator("#feedback")).toHaveText("正解です！")
  await openArchive(page)
  await expect(f.locator(".archive small")).toHaveCount(2)
  await expect(f.locator('[data-action="pick2026-12-28"]')).toContainText(
    "解答閲覧",
  )
  await expect(f.locator('[data-action="pick2026-12-27"]')).toContainText(
    "ヒントあり正解",
  )
})

test("誤答を含む最短タイムだけを日付別に保存し、過去の問題に再挑戦できる", async ({
  page,
}) => {
  test.setTimeout(90000)
  await page.clock.setFixedTime(new Date("2026-12-27T10:00:00+09:00"))
  await page.addInitScript(() => {
    if (window === window.top) return
    Object.defineProperty(performance, "now", {
      value: () => Number(document.documentElement?.dataset.testMs ?? 0),
    })
  })
  const f = await openPuzzle(page)
  const time = async (ms: number) =>
    f.locator("html").evaluate((doc, t) => {
      doc.dataset.testMs = String(t)
    }, ms)
  const line = ["４一龍", "同玉", "４二金"]
  await time(10000)
  await answer(page, ["４一龍", "同玉", "３二金"])
  await expect(f.locator("#best")).toHaveText("未記録")
  await time(23000)
  await answer(page, line)
  await expect(f.locator("#best")).toHaveText("00:23")
  await f.locator("[data-action=retry]").click()
  await time(56000)
  await answer(page, line)
  await expect(f.locator("#clock")).toHaveText("00:33")
  await expect(f.locator("#best")).toHaveText("00:23")
  await page.clock.setFixedTime(new Date("2026-12-28T10:00:00+09:00"))
  await openPuzzle(page)
  await f.getByText("解答を見る").click()
  await expect(f.locator("#best")).toHaveText("未記録")
  await f.locator("#list").click()
  await f.locator('[data-action="pick2026-12-27"]').click()
  await time(5000)
  await page.locator("#study").click()
  await time(65000)
  await page.getByRole("button", { name: "詰め将棋" }).click()
  await page.locator("#three-moves").click()
  await expect(f.locator("#catalog")).toBeVisible()
  await time(85000)
  await f.locator('[data-action="pick2026-12-27"]').click()
  await time(90120)
  await f.locator("[data-action=hint]").click()
  await f.locator("[data-action=resume]").click()
  await answer(page, line)
  await expect(f.locator("#best")).toHaveText("00:10（ヒントあり）")
  await expect(f.locator(".result")).toContainText("自力正解")
  await f.locator("[data-action=retry]").click()
  await time(100130)
  await answer(page, line)
  await expect(f.locator("#clock")).toHaveText("00:10")
  await expect(f.locator("#best")).toHaveText("00:10（ヒントあり）")
  await openArchive(page)
  await expect(f.locator('[data-action="pick2026-12-28"]')).toContainText(
    "未記録",
  )
  await expect(f.locator('[data-action="pick2026-12-27"]')).toContainText(
    "00:10",
  )
})

test("失敗例の合駒で後手の歩が減り、初形で元に戻る", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-31T10:00:00+09:00"))
  const f = await openPuzzle(page)
  await f.locator("#list").click()
  await f.locator('[data-action="pick2026-12-30"]').click()
  const pawns = f.locator("#whiteHand .stock").last()
  await expect(pawns).toHaveText("歩17")
  await f.getByText("解答を見る").click()
  await f.getByText("失敗例").click()
  await f.locator(".steps button").last().click()
  await expect(pawns).toHaveText("歩16")
  await f.getByText("初形").click()
  await expect(pawns).toHaveText("歩17")
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    const upper = await f.locator("#whiteHand").boundingBox()
    const files = await f.locator("#files").boundingBox()
    expect(upper!.y + upper!.height).toBeLessThanOrEqual(files!.y)
    expect(
      await f.locator("html").evaluate((e) => e.scrollWidth <= e.clientWidth),
    ).toBe(true)
  }
})

test("共通ヘッダーで手数を選び、練習中にも検討に戻れる", async ({ page }) => {
  await page.goto("/")
  const trigger = page.locator("header .tsume-link")
  const menu = page.locator("#tsume-menu")
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    await trigger.click()
    await expect(page.locator("#three-moves")).toHaveCSS(
      "background-color",
      "rgb(255, 255, 255)",
    )
    await expect(menu.locator("button:disabled")).toHaveCount(2)
    await expect(menu).toContainText("1手詰今後対応予定")
    await expect(menu).toContainText("5手詰今後対応予定")
    await expect(menu).not.toContainText("後手番")
    expect(
      await page
        .locator("html")
        .evaluate((e) => e.scrollWidth <= e.clientWidth),
    ).toBe(true)
    await page.locator("#three-moves").click()
    await expect(menu).toBeHidden()
    await expect(page.locator("header #scanOpen")).toBeHidden()
    const box = await page.locator(".practice iframe").boundingBox()
    expect(box!.height).toBeGreaterThan(600)
    await expect(
      page.frameLocator(".practice iframe").locator("#catalog h1"),
    ).toContainText("3手詰")
  }
  await page.locator("#open").click()
  await expect(page.locator("#modal")).toBeVisible()
  await page.keyboard.press("Escape")
  await page.locator("#scanOpen").click()
  await expect(page.locator(".practice")).toBeHidden()
  await expect(page.locator("#scanBoard span")).toHaveCount(40)
})

test("日付で未挑戦の過去問を選択し、正解済みの日と区別する", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-29T10:00:00+09:00"))
  const f = await openPuzzle(page)
  await expect(f.locator("#progress")).toContainText("2026年12月29日")
  await expect(f.locator("#progress")).not.toContainText("第3問")
  await f.locator("#list").click()
  await expect(f.locator(".archive button")).toHaveCount(29)
  await expect(f.locator('[data-action="newer"]')).toBeDisabled()
  await f.getByText("前月").click()
  await expect(f.locator(".archive button").first()).toContainText("11月30日")
  await f.getByText("翌月").click()
  const past = f.locator('[data-action="pick2026-12-27"]')
  await expect(past).toContainText("未挑戦")
  await past.click()
  await answer(page, ["４一龍", "同玉", "４二金"])
  await openArchive(page)
  await expect(past).toContainText("正解済")
  await expect(f.locator(".archive button").first()).toContainText("未挑戦")
})
test("モーダル内のタップでは閉じず外側のタップで閉じて回答を保持する", async ({
  page,
}) => {
  const f = await openPuzzle(page)
  const field = f.locator("[name=file]").first()
  await field.selectOption("４")
  const redundant =
    /駒を動かさずに|最後の一手まで|[9９]\s*[xX×ｘ]\s*[9９]|盤の上に後手/
  await expect(f.locator("main")).not.toContainText(redundant)
  await f.locator("#list").tap()
  await expect(f.locator("dialog")).toBeHidden()
  await expect(f.locator("#puzzle")).toBeHidden()
  await f.locator("[data-action=help]").tap()
  await expect(f.locator("#modal")).toContainText("「同」")
  await expect(f.locator("#modal")).not.toContainText(redundant)
  await f.locator("dialog h2").tap()
  await expect(f.locator("dialog")).toBeVisible()
  const box = (await page.locator(".practice iframe").boundingBox())!
  await page.touchscreen.tap(box.x + 3, box.y + 3)
  await expect(f.locator("dialog")).not.toBeVisible()
  await f.locator('[aria-current="date"]').tap()
  await expect(field).toHaveValue("４")
})

test("盤と回答欄が一画面に収まり、ヒントの前後で位置と入力を保つ", async ({
  page,
}) => {
  const f = await openPuzzle(page)
  for (const [width, height] of [
    [375, 667],
    [390, 844],
    [430, 932],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height })
    const board = f.locator("#board")
    const initial = await board.boundingBox()
    const field = f.locator("[name=file]").first()
    await field.selectOption("４")
    await f.locator("[data-action=submit]").click()
    await expect(f.locator("select")).toHaveCount(12)
    const bounds = await f
      .locator("html")
      .evaluate((e) => [
        e.scrollHeight - e.clientHeight,
        e.scrollWidth - e.clientWidth,
      ])
    expect(bounds).toEqual([0, 0])
    await expect(f.locator(".actions button").last()).toBeInViewport({
      ratio: 1,
    })
    await f.locator("[data-action=hint]").click()
    expect(await board.boundingBox()).toEqual(initial)
    await f.locator("[data-action=resume]").click()
    await expect(field).toHaveValue("４")
    expect(await board.boundingBox()).toEqual(initial)
  }
})

test("一覧の閲覧時間を計測せず、手数を選び直すと一覧へ戻る", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-27T10:00:00+09:00") })
  await page.goto("/?example=opening")
  const f = page.frameLocator(".practice iframe")
  const choose = async () => {
    await page.locator(".tsume-link").click()
    await page.locator("#three-moves").click()
    await expect(f.locator("#catalog")).toBeVisible()
    await expect(f.locator("#board")).toBeHidden()
    await expect(f.locator("dialog")).toBeHidden()
  }
  await choose()
  await page.clock.fastForward(60000)
  await expect(f.locator("#clock")).toHaveCount(0)
  await f.locator('[data-action="pick#1"]').click()
  await expect(f.locator("#clock")).toHaveText("00:00")
  await choose()
  await expect(f.locator('[data-action="pick#1"]')).toContainText("中断中")
})

test("番号別に30問を選べて、ランダムでは一巡まで重複しない", async ({
  page,
}) => {
  test.setTimeout(100000)
  await page.goto("/?example=opening")
  await page.locator(".tsume-link").click()
  await page.locator("#three-moves").click()
  const f = page.frameLocator(".practice iframe")
  const rows = f.locator(".archive button")
  await expect(rows).toHaveCount(30)
  await expect(rows.first()).toContainText("第1問")
  await expect(rows.last()).toContainText("第30問")
  await rows.last().click()
  await answer(page, ["１二銀", "同金", "２一金"])
  await expect(f.locator("#feedback")).toHaveText("正解です！")
  await f.locator("#list").click()
  await expect(rows.last()).toContainText("正解済")
  await expect(f.locator(".months")).toContainText("正解 1 / 30")
  await f.locator("[data-action=daily]").click()
  await expect(rows.first()).toContainText("未挑戦")
  await f.locator("[data-action=book]").click()
  await f.locator("[data-action=random]").click()
  const seen = new Set<string>()
  for (let i = 0; i < 30; i++) {
    await expect(f.locator("#answers")).toBeVisible()
    seen.add(await f.locator("#date").innerText())
    await f.locator("[data-action=show]").click()
    await expect(f.locator(".steps button")).toHaveCount(4)
    if (i < 29) await f.locator("[data-action=next]").click()
  }
  expect(seen.size).toBe(30)
})
