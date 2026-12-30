import { test, expect, type Page } from "@playwright/test"

test.use({ hasTouch: true, timezoneId: "Asia/Tokyo" })
async function openArchive(page: Page) {
  await page.goto("/")
  await page.getByRole("button", { name: "詰め将棋" }).click()
  await page.locator("#three-moves").click()
  const f = page.frameLocator(".practice iframe")
  await expect(f.locator("#catalog")).toBeVisible()
  await expect(f.locator("#puzzle")).toBeHidden()
  await expect(f.locator("#clock")).toHaveCount(0)
  return f
}
async function openPuzzle(page: Page, number = 1) {
  const f = await openArchive(page)
  await f.locator(`[data-action="pick#${number}"]`).click()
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
  await expect(page.locator("#home")).toBeHidden()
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
  await f.locator("#list").click()
  await f.locator("[data-action=back]").click()
  await page.click("#selection .home-link")
  await expect(page.locator("#study")).toBeVisible()
})
test("ヒント利用と閲覧を問題別に保存し、解き直しで書き換えない", async ({
  page,
}) => {
  const f = await openPuzzle(page)
  await answer(page, ["４一龍", "同玉", "１二金"])
  for (let i = 0; i < 3; i++) await f.locator("[data-action=hint]").click()
  await expect(f.locator("aside").last()).toContainText("2 手")
  await f.locator("[data-action=resume]").click()
  await answer(page, ["４一龍", "４一玉", "４二金"])
  await expect(f.locator(".result")).toContainText("ヒントあり正解 ・ 2回回答")
  await openPuzzle(page, 2)
  await expect(f.locator("#progress")).toContainText("第2問")
  await f.getByText("解答を見る").click()
  await f.getByText("もう一度").click()
  await answer(page, ["１二銀", "同銀", "３一飛成"])
  await expect(f.locator("#feedback")).toHaveText("正解です！")
  await openArchive(page)
  await expect(f.locator(".archive small")).toHaveCount(2)
  await expect(f.locator('[data-action="pick#2"]')).toContainText("解答閲覧")
  await expect(f.locator('[data-action="pick#1"]')).toContainText(
    "ヒントあり正解",
  )
})

test("誤答を含む最短タイムだけを問題別に保存し、別の問題に再挑戦できる", async ({
  page,
}) => {
  test.setTimeout(90000)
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
  await openPuzzle(page, 2)
  await f.getByText("解答を見る").click()
  await expect(f.locator("#best")).toHaveText("未記録")
  await f.locator("#list").click()
  await f.locator('[data-action="pick#1"]').click()
  await time(5000)
  await f.locator("#list").click()
  await f.locator("[data-action=back]").click()
  await page.click("#selection .home-link")
  await time(65000)
  await page.getByRole("button", { name: "詰め将棋" }).click()
  await page.locator("#three-moves").click()
  await expect(f.locator("#catalog")).toBeVisible()
  await time(85000)
  await f.locator('[data-action="pick#1"]').click()
  await time(95120)
  await f.locator("[data-action=hint]").click()
  await f.locator("[data-action=resume]").click()
  await answer(page, line)
  await expect(f.locator("#best")).toHaveText("00:10（ヒントあり）")
  await expect(f.locator("#content")).not.toContainText("自己ベスト")
  await expect(f.locator(".result")).toContainText("自力正解")
  await f.locator("[data-action=retry]").click()
  await time(105130)
  await answer(page, line)
  await expect(f.locator("#clock")).toHaveText("00:10")
  await expect(f.locator("#best")).toHaveText("00:10（ヒントあり）")
  await openArchive(page)
  await expect(f.locator('[data-action="pick#2"]')).toContainText("未記録")
  await expect(f.locator('[data-action="pick#1"]')).toContainText("00:10")
})

test("失敗例の合駒で後手の歩が減り、初形で元に戻る", async ({ page }) => {
  const f = await openPuzzle(page)
  await f.locator("#list").click()
  await f.locator('[data-action="pick#4"]').click()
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

test("ホームから手数を選び、一覧から手数選択とホームに戻れる", async ({
  page,
}) => {
  await page.goto("/")
  const trigger = page.locator(".tsume-link")
  const menu = page.locator("#tsume-menu")
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    await trigger.click()
    await expect(page.locator("#three-moves")).toHaveCSS(
      "background-color",
      "rgb(255, 255, 255)",
    )
    await expect(menu.locator("#one-move")).toBeEnabled()
    await expect(menu.locator("#five-moves")).toBeEnabled()
    await expect(menu).not.toContainText("後手番")
    expect(
      await page
        .locator("html")
        .evaluate((e) => e.scrollWidth <= e.clientWidth),
    ).toBe(true)
    await page.locator("#three-moves").click()
    await expect(menu).toBeHidden()
    await expect(page.locator("#scanOpen")).toBeHidden()
    const box = await page.locator(".practice iframe").boundingBox()
    expect(box!.height).toBeGreaterThan(600)
    await expect(
      page.frameLocator(".practice iframe").locator("#catalog h1"),
    ).toContainText("3手詰め")
    await page
      .frameLocator(".practice iframe")
      .locator("[data-action=back]")
      .click()
    await page.click("#selection .home-link")
  }
  await page.click("#study")
  await page.locator("#open").click()
  await expect(page.locator("#modal")).toBeVisible()
  await page.keyboard.press("Escape")
  await page.locator("#scanOpen").click()
  await expect(page.locator(".practice")).toBeHidden()
  await expect(page.locator("#scanBoard span")).toHaveCount(40)
})

test("問題一覧は番号のみで既存の番号別記録を引き継ぐ", async ({ page }) => {
  await page.addInitScript(() => {
    if (window === window.top) return
    const result = JSON.stringify({
      result: "自力正解",
      attempts: 1,
      hints: 0,
      bestMs: 17000,
    })
    localStorage.setItem("shogi-study:daily:v1:2026-12-27", result)
    localStorage.setItem("shogi-study:daily:v1:#2", result)
  })
  const f = await openArchive(page)
  await expect(f.locator("#catalog")).not.toContainText(/日付|前月|翌月|今日/)
  await expect(f.locator(".summary")).toContainText("正解 1 / 30")
  await expect(f.locator(".archive button").first()).toContainText("未クリア")
  await expect(f.locator(".archive button").nth(1)).toContainText("00:17")
  await f.locator(".archive button").first().click()
  await f.locator("[data-action=show]").click()
  await f.getByText("次の問題").click()
  await expect(f.locator("#problemNumber")).toHaveText("第2問")
  await expect(f.locator("#best")).toHaveText("00:17")
})
test("モーダル内のタップでは閉じず外側のタップで閉じ、再挑戦時は入力が空になる", async ({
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
  await f.locator('[data-action="pick#1"]').tap()
  await expect(field).toHaveValue("")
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

test("一覧に戻ると入力、計測、回答回数、ヒント履歴をリセットする", async ({
  page,
}) => {
  await page.clock.install()
  const f = await openPuzzle(page)
  await answer(page, ["４一龍", "同玉", "１二金"])
  await f.locator("[data-action=hint]").click()
  await expect(
    page.evaluate(() => localStorage.getItem("shogi-study:daily:v1:#1")),
  ).resolves.toBeNull()
  await page.clock.fastForward(15000)
  await f.locator("#list").click()
  const row = f.locator('[data-action="pick#1"]')
  await expect(row).toContainText("未クリア")
  await expect(row.locator("small")).toHaveCount(0)
  await row.click()
  await expect(f.locator("#clock")).toHaveText("00:00")
  await expect(f.locator("[name=file]").first()).toHaveValue("")
  await expect(f.locator("#feedback")).toBeEmpty()
  await expect(f.locator("aside")).toHaveCount(0)
  await answer(page, ["４一龍", "同玉", "４二金"])
  await expect(f.locator(".result")).toContainText("自力正解 ・ 1回回答")
  await expect(f.locator("#best")).not.toContainText("ヒントあり")
})

test("旧版の挑戦中の記録を無視し、解答閲覧時に今回の記録だけを保存する", async ({
  page,
}) => {
  await page.goto("/")
  await page.evaluate(() => {
    localStorage.setItem(
      "shogi-study:daily:v1:#1",
      JSON.stringify({ result: "挑戦中", attempts: 4, hints: 3 }),
    )
  })
  const f = await openPuzzle(page)
  await answer(page, ["４一龍", "同玉", "１二金"])
  await f.locator("[data-action=hint]").click()
  await f.locator("[data-action=resume]").click()
  await f.getByText("解答を見る").click()
  await openArchive(page)
  await expect(f.locator('[data-action="pick#1"] small')).toHaveText(
    "初回 解答閲覧 ・ 回答 1回 ・ ヒント 1段階",
  )
})

test("一覧の閲覧時間を計測せず、手数を選び直すと一覧へ戻る", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-27T10:00:00+09:00") })
  await page.goto("/")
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
  await f.locator("#list").click()
  await f.locator("[data-action=back]").click()
  await page.click("#selection .home-link")
  await choose()
  await expect(f.locator('[data-action="pick#1"]')).toContainText("未クリア")
})

test("番号別に30問を選べて、ランダムでは一巡まで重複しない", async ({
  page,
}) => {
  test.setTimeout(100000)
  await page.goto("/")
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
  await expect(f.locator(".summary")).toContainText("正解 1 / 30")
  await expect(rows.first()).toContainText("未クリア")
  await f.locator("[data-action=random]").click()
  const seen = new Set<string>()
  for (let i = 0; i < 30; i++) {
    await expect(f.locator("#answers")).toBeVisible()
    seen.add(await f.locator("#problemNumber").innerText())
    await f.locator("[data-action=show]").click()
    await expect(f.locator(".steps button")).toHaveCount(4)
    if (i < 29) await f.locator("[data-action=next]").click()
  }
  expect(seen.size).toBe(30)
})

test("駒の候補は手番ごとに重複を除き、成りや同玉を反映しても初形を保つ", async ({
  page,
}) => {
  const f = await openPuzzle(page)
  const initial = await f.locator("#diagram").innerHTML()
  const pieces = f.locator("select[name=piece]")
  const first = pieces.nth(0),
    second = pieces.nth(1),
    third = pieces.nth(2)
  await expect(first.locator("option")).toHaveText(["駒", "金", "角", "龍"])
  await expect(second.locator("option")).toHaveText([
    "駒",
    "歩",
    "香",
    "桂",
    "銀",
    "金",
    "角",
    "飛",
    "玉",
  ])
  await expect(third.locator("option")).toHaveText(["駒", "金", "角", "龍"])
  const row = f.locator(".move").first()
  await row.locator("[name=file]").selectOption("４")
  await row.locator("[name=rank]").selectOption("二")
  await first.selectOption("角")
  await row.locator("[name=suffix]").selectOption("成")
  await expect(third.locator("option")).toHaveText(["駒", "金", "馬", "龍"])
  await third.selectOption("馬")
  await row.locator("[name=suffix]").selectOption("")
  await expect(third).toHaveValue("")
  await row.locator("[name=rank]").selectOption("一")
  await first.selectOption("龍")
  await f.locator(".move").nth(1).locator("[name=file]").selectOption("同")
  await second.selectOption("玉")
  await expect(third.locator("option")).toHaveText(["駒", "金", "角"])
  await expect(f.locator("#diagram")).toHaveJSProperty("innerHTML", initial)
})

test("5手詰めの再回答、解説と手数別の記録", async ({ page }) => {
  await page.goto("/?tsume=5")
  const five = page.frameLocator('iframe[data-depth="5"]')
  await expect(five.locator("#catalog h1")).toContainText("5手詰め")
  await expect(five.locator(".archive button")).toHaveCount(30)
  await five.locator('[data-action="pick#1"]').click()
  await expect(five.locator(".move")).toHaveCount(5)
  await expect(five.locator(".move").nth(3)).toContainText("△")
  await five.locator("[data-action=submit]").click()
  await expect(five.locator("#feedback")).toContainText("５手")
  await answer(page, ["２三桂", "２一玉", "３一桂成", "１一玉", "１三香"])
  await expect(five.locator("#feedback")).toContainText("不正解")
  for (let i = 0; i < 3; i++) await five.locator("[data-action=hint]").click()
  await expect(five.locator(".hints")).toContainText("4 手")
  await five.locator("[data-action=resume]").click()
  await five.getByLabel("5手目の段").selectOption("二")
  await five.locator("[data-action=submit]").click()
  await expect(five.locator("#feedback")).toContainText("正解です！")
  await five.locator("[data-action=show]").click()
  await five.locator("[data-action=step5]").click()
  await expect(five.locator("#board .active")).toHaveAccessibleName("1二先手香")
  await five.locator("[data-action=miss]").click()
  await expect(five.locator(".steps button")).toHaveCount(3)
  await five.locator("[data-action=next]").click()
  await five.getByLabel("1手目の筋").selectOption("２")
  await five.locator("#list").click()
  await five.locator("[data-action=back]").click()
  await page.locator("#three-moves").click()
  const three = page.frameLocator('iframe[data-depth="3"]')
  await expect(three.locator(".summary")).toContainText("正解 0 / 30")
  await three.locator("[data-action=back]").click()
  await page.locator("#five-moves").click()
  await expect(five.locator(".summary")).toContainText("正解 1 / 30")
  await five.locator('[data-action="pick#2"]').click()
  await expect(five.getByLabel("1手目の筋")).toHaveValue("")
})

test("5手詰めの盤と回答欄が一画面に収まる", async ({ page }) => {
  await page.goto("/?tsume=5")
  const f = page.frameLocator(".practice iframe")
  await f.locator('[data-action="pick#1"]').click()
  for (const [width, height] of [
    [375, 667],
    [390, 844],
    [430, 932],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(f.locator(".actions button").last()).toBeInViewport({
      ratio: 1,
    })
    await expect(f.locator("#board")).toBeInViewport({ ratio: 1 })
  }
})

test("途中に誤答があっても飛成の後に龍を入力できる", async ({ page }) => {
  await page.goto("/?tsume=5")
  const f = page.frameLocator(".practice iframe")
  await f.locator('[data-action="pick#1"]').click()
  await answer(page, ["２三桂", "２二玉", "３一飛成", "１二玉", "１三龍"])
  await expect(f.locator("#feedback")).toContainText("不正解")
  await expect(f.getByLabel("5手目の駒")).toHaveValue("龍")
  await f.getByLabel("3手目の補足").selectOption("不成")
  await expect(f.getByLabel("5手目の駒")).toHaveValue("")
})

for (const depth of [3, 5]) {
  test(`${depth}手詰めで「同」を選んだ行の段だけグレーアウトする`, async ({ page }) => {
    await page.goto(`/?tsume=${depth}&problem=1`)
    const f = page.frameLocator(".practice iframe")
    const file = f.getByLabel("2手目の筋")
    const rank = f.getByLabel("2手目の段")
    await rank.selectOption("二")
    await file.selectOption("同")
    await expect(rank).toBeDisabled()
    await expect(rank).toHaveCSS("appearance", "auto")
    await expect(rank).toHaveValue("")
    await expect(rank).toHaveCSS("background-color", "rgb(227, 229, 228)")
    await expect(f.getByLabel("3手目の段")).toBeEnabled()
    await file.selectOption("２")
    await expect(rank).toBeEnabled()
    await expect(rank).toHaveCSS("background-color", "rgb(255, 255, 255)")
    await rank.selectOption("一")
  })
}

test("1手詰めのヒント、再回答、解説と手数別の記録", async ({ page }) => {
  await page.goto("/")
  await page.locator(".tsume-link").click()
  await page.locator("#one-move").click()
  const one = page.frameLocator('iframe[data-depth="1"]')
  await expect(one.locator(".archive button")).toHaveCount(30)
  await one.locator('[data-action="pick#1"]').click()
  await expect(page).toHaveURL(/\?tsume=1&problem=1$/)
  await expect(one.locator(".move")).toHaveCount(1)
  await one.locator("[data-action=submit]").click()
  await expect(one.locator("#feedback")).toContainText("１手目")
  await answer(page, ["５二歩"])
  await expect(one.locator("#feedback")).toContainText("不正解")
  for (let i = 0; i < 2; i++) await one.locator("[data-action=hint]").click()
  await expect(one.locator(".hints aside")).toHaveCount(2)
  await expect(one.locator("[data-action=hint]")).toHaveCount(0)
  await one.locator("[data-action=resume]").click()
  await answer(page, ["５二金"])
  await expect(one.locator("#feedback")).toContainText("正解です！")
  await one.locator("[data-action=show]").click()
  await expect(one.locator(".steps button")).toHaveCount(2)
  await expect(one.locator("#board .active")).toHaveAccessibleName("5二先手金")
  await one.locator("[data-action=miss]").click()
  await one.locator("[data-action=step2]").click()
  await one.locator("#list").click()
  await expect(one.locator("#catalog")).toBeVisible()
  await page.reload()
  await expect(one.locator(".summary")).toContainText("正解 1 / 30")
  await one.locator("[data-action=back]").click()
  await page.locator("#three-moves").click()
  const three = page.frameLocator('iframe[data-depth="3"]')
  await expect(three.locator(".summary")).toContainText("正解 0 / 30")
})

test("検討と詰め将棋で盤の木目と駒の意匠を共有する", async ({ page }) => {
  function appearance(board: Element) {
    const face = getComputedStyle(board.querySelector(".piece i")!)
    return {
      wood: getComputedStyle(board, "::before").backgroundImage,
      edge: getComputedStyle(board).boxShadow,
      shape: face.clipPath,
      finish: face.backgroundImage,
      font: face.fontFamily,
    }
  }
  const puzzle = await openPuzzle(page)
  const expected = await puzzle.locator("#board").evaluate(appearance)
  await page.goto("/?example=opening")
  await page.waitForSelector("#board .piece i")
  expect(await page.locator("#board").evaluate(appearance)).toEqual(expected)
})

test("ランダムは手数を伏せて出題し、記録を手数別の一覧に反映する", async ({ page }) => {
  // 全90問のうち31問目（3手詰めの第1問）を選ぶ。
  await page.addInitScript(() => { Math.random = () => 0.334 })
  await page.goto("/?view=tsume")
  await page.getByRole("button", { name: "ランダム" }).click()
  const f = page.frameLocator('iframe[data-depth="random"]')
  await expect(f.locator("#title")).toHaveText("ランダム")
  await expect(f.locator("#problemNumber")).toBeEmpty()
  await expect(f.locator(".move")).toHaveCount(1)
  await answer(page, ["４一龍"])
  await expect(f.locator("#feedback")).toContainText("不正解")
  expect(await page.evaluate(() => localStorage.getItem("shogi-study:daily:v1:#1"))).toBeNull()
  await f.locator("[data-action=extend]").click()
  await f.locator("[data-action=extend]").click()
  await expect(f.locator(".move")).toHaveCount(5)
  await f.locator("[data-action=shorten]").click()
  await expect(f.locator(".move").first().locator("[name=piece]")).toHaveValue("龍")
  await answer(page, ["４一龍", "同玉", "４二金"])
  await expect(f.locator("#title")).toHaveText("3手詰め")
  await expect(f.locator(".result")).toContainText("2回回答")
  await f.locator("[data-action=next]").click()
  await expect(f.locator("#title")).toHaveText("ランダム")
  await f.locator("[data-action=show]").click()
  await expect(f.locator("#title")).toHaveText("1手詰め")
  await f.locator("#list").click()
  await page.locator("#three-moves").click()
  const three = page.frameLocator('iframe[data-depth="3"]')
  await expect(three.locator('[data-action="pick#1"]')).toContainText("正解済")
})

test("ランダムの手順を増減しても盤面と操作ボタンは動かず、回答欄だけがスクロールする", async ({ page }) => {
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932]]) {
    await page.setViewportSize({ width, height })
    await page.goto("/?tsume=random")
    const f = page.frameLocator(".practice iframe")
    const board = f.locator("#board")
    const rows = f.locator("#answers")
    const submit = f.locator("[data-action=submit]")
    await expect(board).toBeVisible()
    const initial = await board.boundingBox()
    const controls = await submit.boundingBox()
    for (const count of [3, 5, 3, 1]) {
      const action = count > await f.locator(".move").count() ? "extend" : "shorten"
      await f.locator(`[data-action=${action}]`).click()
      await expect(f.locator(".move")).toHaveCount(count)
      expect(await board.boundingBox()).toEqual(initial)
      expect(await submit.boundingBox()).toEqual(controls)
      await expect(submit).toBeInViewport({ ratio: 1 })
      await expect(f.locator(".move").last()).toBeInViewport({ ratio: 1 })
      expect(await rows.evaluate(e => e.scrollTop > 0)).toBe(count === 5)
      if (count === 5) {
        await rows.evaluate(e => { e.scrollTop = 0 })
        await expect(f.locator(".move").first()).toBeInViewport({ ratio: 1 })
        expect(await board.boundingBox()).toEqual(initial)
      }
    }
  }
})

test("回答中はホーム移動を確認し、問題一覧からは直接ホームに戻れる", async ({ page }) => {
  await page.goto("/?tsume=3&problem=1")
  const f = page.frameLocator('iframe[data-depth="3"]')
  const field = f.locator("[name=file]").first()
  await field.selectOption("４")
  await f.locator("#home").click()
  await f.getByText("続ける").click()
  await expect(field).toHaveValue("４")
  await f.locator("#home").click()
  await f.getByText("中止する", { exact: true }).click()
  await expect(page.locator("#home")).toBeVisible()
  await page.goto("/?tsume=3")
  await f.locator("[data-home]").click()
  await expect(page.locator("#home")).toBeVisible()
})
