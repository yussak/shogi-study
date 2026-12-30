import { expect, test } from "@playwright/test"
test("編集をキャンセルした後も、平手のまま検討を開始できる", async ({ page }) => {
  await page.goto("/")
  await expect(page.locator("#modes")).toHaveCount(0)
  await page.click("#study")
  await page.click("#scanOpen")
  await expect(page.locator("#scanBoard span")).toHaveCount(40)
  await page.mouse.click(2, 2)
  await expect(page.locator("#scan")).toBeHidden()
  await page.click("#scanOpen")
  await page.click("#startScan")
  await page.waitForSelector("#board .cell")
  await expect(page.locator('[data-square="5e"]')).toBeEmpty()
})

test("手動配置は初期の40枚だけを使い、初期値は先手番で開始する", async ({
  page,
}) => {
  await page.goto("/")
  await page.click("#study")
  await page.click("#scanOpen")
  const cells = page.locator("#scanBoard button")
  await cells.nth(40).click()
  await expect(cells.nth(40)).toBeEmpty()
  await expect(page.locator("#scanBoard span")).toHaveCount(40)
  await expect(page.locator("#editSide")).toHaveValue("b")
  await cells.nth(20).click()
  await cells.nth(29).click()
  await page.click("#startScan")
  await expect(page.locator('[data-square="7d"]')).toHaveText("歩")
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await expect(page.locator("#aiReply")).toBeHidden()
  await expect(page.locator("#matta")).toBeDisabled()
})

test("編集を開くと平手が表示され、対局と同じ駒を選んで移動できる", async ({
  page,
}) => {
  await page.goto("/")
  await page.click("#study")
  await page.click("#scanOpen")
  await page.click("#startScan")
  await page.waitForSelector("#board .away span")
  const style = (id: string) =>
    page.locator(id).evaluate((el) => {
      const piece = getComputedStyle(el.querySelector(".away .piece i")!)
      return [
        getComputedStyle(el).backgroundImage,
        getComputedStyle(el.querySelector(".cell")!).borderRight,
        piece.clipPath,
        piece.backgroundImage,
        piece.transform,
      ]
    })
  const studyStyle = await style("#board")
  await page.click("#workspace .home-link")
  await page.click("#study")
  await page.click("#scanOpen")
  await expect(page.locator("#initialBoard, #blankBoard")).toHaveCount(0)
  await expect(page.locator("#scanFiles")).toHaveText("９８７６５４３２１")
  await expect(page.locator("#scanRanks")).toHaveText("一二三四五六七八九")
  await expect(page.locator("#scanBoard .cell.away span")).toHaveCount(20)
  await expect(page.locator("#scanBoard .cell:not(.away) span")).toHaveCount(20)
  expect(await style("#scanBoard")).toEqual(studyStyle)
  const cells = page.locator("#scanBoard button")
  const tap = (i: number) => cells.nth(i).click()
  await expect(cells).toHaveCount(81)
  expect((await cells.allTextContents()).filter(Boolean)).toHaveLength(40)
  await expect(cells.nth(10)).toHaveAttribute("aria-label", "８二後手飛車")
  await expect(cells.nth(70)).toHaveAttribute("aria-label", "２八先手飛車")
  await tap(56)
  await expect(cells.nth(56)).toHaveAttribute("aria-pressed", "true")
  await tap(38)
  await expect(cells.nth(56)).toHaveText("")
  await expect(cells.nth(38)).toHaveText("歩")
  const orange = "rgb(255, 159, 67)"
  await expect(cells.nth(56)).toHaveCSS("background-color", orange)
  await tap(20)
  await tap(29)
  await expect(cells.nth(20)).toHaveCSS("background-color", orange)
  await expect(page.locator("#scanBoard .last-from")).toHaveCount(1)
  await tap(29)
  await tap(20)
  await tap(0)
  await tap(1)
  await expect(cells.nth(1)).toHaveAttribute("aria-label", "８一後手香車")
  await expect(cells.nth(0)).toHaveText("桂")
  await tap(1)
  await tap(0)
  await page.click("#startScan")
  await expect(page.locator('[data-square="7e"]')).toHaveText("歩")
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await page.click("#workspace .home-link")
  await page.click("#study")
  await page.click("#scanOpen")
  await expect(cells.nth(56)).toHaveText("歩")
  await tap(10)
  await tap(10)
  await tap(10)
  await tap(80)
  await expect(cells.nth(80)).toHaveAttribute("aria-label", "１九後手龍王")
  await tap(80)
  await tap(80)
  await expect(cells.nth(80)).toHaveAttribute("aria-label", "１九後手飛車")
})

test("両側の駒取り、成駒の取り戻し、駒台からの配置と初期化", async ({
  page,
}) => {
  await page.goto("/")
  await page.click("#study")
  await page.click("#scanOpen")
  const cells = page.locator("#scanBoard button")
  const tap = (i: number) => cells.nth(i).click()
  const near = page.locator("#blackHand .tray")
  const far = page.locator("#whiteHand .tray")
  await expect(near).toBeEmpty()
  await expect(far).toBeEmpty()
  await tap(54)
  await tap(54)
  await expect(page.locator("#editSquare")).toHaveCount(0)
  await expect(cells.nth(54)).toHaveText("と")
  await tap(54)
  await tap(54)
  await expect(cells.nth(54)).toHaveText("歩")
  await tap(54)
  await tap(18)
  await expect(cells.nth(54)).toBeEmpty()
  await expect(cells.nth(18)).toHaveAttribute("aria-label", "９三先手歩兵")
  await expect(near).toHaveText("歩")
  await tap(55)
  await tap(19)
  await expect(near).toHaveText("歩2")
  await expect(page.locator("#scanBoard span")).toHaveCount(38)
  await near.locator("button").click()
  await tap(36)
  await expect(page.locator("#scanBoard .last-from")).toHaveCount(0)
  await expect(cells.nth(36)).toHaveAttribute("aria-label", "９五先手歩兵")
  await expect(near).toHaveText("歩")
  await near.locator("button").click()
  await tap(37)
  await expect(page.locator("#scanBoard span")).toHaveCount(40)
  await expect(near).toBeEmpty()
  await tap(70)
  await tap(70)
  await expect(cells.nth(70)).toHaveText("龍")
  await tap(20)
  await tap(70)
  await expect(cells.nth(20)).toHaveCSS("background-color", "rgb(255, 159, 67)")
  await expect(far).toHaveText("飛")
  await expect(cells.nth(70)).toHaveAttribute("aria-label", "２八後手歩兵")
  await far.locator("button").click()
  await page.click("#resetBoard")
  await expect(far).toBeEmpty()
  await expect(near).toBeEmpty()
  await expect(page.locator("#scanBoard span")).toHaveCount(40)
  await expect(cells.nth(70)).toHaveAttribute("aria-label", "２八先手飛車")
  await expect(
    page.locator("#scan .chosen, #scanBoard .last-from"),
  ).toHaveCount(0)
  await tap(54)
  await tap(18)
  await page.click("#startScan")
  await expect(page.locator("#near .tray")).toHaveText("歩")
  await expect(page.locator("#far .tray")).toBeEmpty()
})

test("再タップで先後を保って成・不成を切り替え、玉と金は変えない", async ({
  page,
}) => {
  await page.goto("/")
  await page.click("#study")
  await page.click("#scanOpen")
  const cells = page.locator("#scanBoard button")
  for (const [i, name] of [
    [0, "成香"],
    [1, "成桂"],
    [2, "成銀"],
    [3, "金将"],
    [4, "玉将"],
    [16, "龍馬"],
    [70, "龍王"],
    [54, "と"],
  ] as const) {
    const cell = cells.nth(i)
    const original = await cell.getAttribute("aria-label")
    await cell.click()
    await cell.click()
    await expect(cell).toHaveAttribute(
      "aria-label",
      original!.slice(0, 4) + name,
    )
    await expect(page.locator("#scanBoard .chosen")).toHaveCount(0)
    await cell.click()
    await cell.click()
    await expect(cell).toHaveAttribute("aria-label", original!)
  }
})

test("行き所がない段だけ自動で成り、そこでは不成に戻せない", async ({
  page,
}) => {
  await page.goto("/")
  await page.click("#study")
  await page.click("#scanOpen")
  const cells = page.locator("#scanBoard button")
  const move = async (from: number, to: number) => {
    await cells.nth(from).click()
    await cells.nth(to).click()
  }
  for (const [from, to, name] of [
    [54, 0, "先手と"],
    [72, 1, "先手成香"],
    [73, 9, "先手成桂"],
    [26, 80, "後手と"],
    [8, 79, "後手成香"],
    [7, 71, "後手成桂"],
  ] as const) {
    await move(from, to)
    await expect(cells.nth(to)).toHaveAttribute(
      "aria-label",
      new RegExp(name + "$"),
    )
    await move(to, to)
    await expect(cells.nth(to)).toHaveAttribute(
      "aria-label",
      new RegExp(name + "$"),
    )
  }
  await move(0, 18)
  await expect(cells.nth(18)).toHaveText("と")
  await move(18, 18)
  await expect(cells.nth(18)).toHaveText("歩")
  await move(18, 11)
  await expect(cells.nth(11)).toHaveText("歩")
  await move(11, 18)
  await expect(cells.nth(18)).toHaveText("歩")
  await move(18, 18)
  await expect(cells.nth(18)).toHaveText("と")
})

test("駒台からの配置や入れ替えでも行き所を判定する", async ({ page }) => {
  await page.goto("/")
  await page.click("#study")
  await page.click("#scanOpen")
  const cells = page.locator("#scanBoard button")
  const tap = (i: number) => cells.nth(i).click()
  await tap(54)
  await tap(18)
  await tap(0)
  await tap(27)
  await page.locator("#blackHand .tray button").click()
  await tap(0)
  await expect(cells.nth(0)).toHaveText("と")
  await tap(1)
  await tap(63)
  await expect(cells.nth(63)).toHaveAttribute("aria-label", "９八後手成桂")
  await tap(0)
  await tap(55)
  await expect(cells.nth(0)).toHaveText("と")
  await expect(cells.nth(55)).toHaveText("と")
})

for (const [side, from] of [
  ["先手", 56],
  ["後手", 20],
] as const) {
  test(
    side + "の二歩は編集を妨げず、検討開始時にだけ知らせてその場で直せる",
    async ({ page }) => {
      await page.goto("/")
      await page.click("#study")
      await page.click("#scanOpen")
      const cells = page.locator("#scanBoard button")
      const error = page.locator("#scanError")
      await cells.nth(from).click()
      await cells.nth(39).click()
      await expect(cells.nth(39)).toHaveAttribute(
        "aria-label",
        "６五" + side + "歩兵",
      )
      await expect(error).toBeEmpty()
      await page.click("#startScan")
      await expect(error).toHaveText(side + "の６筋が二歩です。")
      await expect(cells.nth(39)).toHaveText("歩")
      if (side === "先手") {
        await cells.nth(57).click()
        await cells.nth(47).click()
      } else {
        await cells.nth(39).click()
        await cells.nth(39).click()
        await expect(cells.nth(39)).toHaveText("と")
      }
      await expect(error).toBeEmpty()
      await page.click("#startScan")
      await expect(page.locator("#scan")).toBeHidden()
      await expect(page.locator('[data-square="6e"]')).toHaveText(
        side === "先手" ? "歩" : "と",
      )
    },
  )
}

test.describe("盤面編集の外側タップ", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 820 } })

  test("内側では閉じず、外側では盤・持ち駒・手番を反映せずに閉じる", async ({
    page,
  }) => {
    await page.goto("/?mode=dojo")
    await page.waitForSelector('[data-square="5e"]')
    const study = page.locator("#board, #far, #near, #turn")
    const before = await study.allTextContents()
    await page.tap("#workspace .home-link")
    await page.tap("#study")
    await page.tap("#scanOpen")
    const dialog = page.locator("#scan")
    await expect(dialog.getByRole("button", { name: "閉じる" })).toHaveCount(0)
    await dialog.locator("#scanHeading").tap()
    await expect(dialog).toBeVisible()
    const cells = page.locator("#scanBoard button")
    await cells.nth(54).tap()
    await cells.nth(18).tap()
    await expect(page.locator("#blackHand .tray")).toHaveText("歩")
    await page.touchscreen.tap(180, 45)
    await expect(dialog).toBeHidden()
    expect(await study.allTextContents()).toEqual(before)
    await page.tap("#scanOpen")
    await expect(cells.nth(54)).toHaveText("歩")
    await expect(page.locator("#blackHand .tray")).toBeEmpty()
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
  })
})

test("編集で後手を選び、配置と手番を保って検討を始める", async ({ page }) => {
  await page.goto("/")
  await page.click("#study")
  await page.click("#scanOpen")
  await page.selectOption("#editSide", "w")
  const cells = page.locator("#scanBoard button")
  await expect(cells.first()).toHaveAttribute("aria-label", /１九/)
  await cells.nth(60).click()
  await cells.nth(51).click()
  await page.click("#startScan")
  await expect(page.locator("#near b")).toHaveText("△後手")
  await expect(page.locator("#turn")).toHaveText("自分の番")
  await expect(page.locator('[data-square="7d"]')).toHaveText("歩")
  await expect(page.locator("#aiReply")).toBeHidden()
})
