import { test, expect } from "./test.ts"

test("ホームの2つの入口が一画面に収まり、検討まで解析を開始しない", async ({
  page,
}) => {
  const requests: string[] = []
  page.on("request", (r) => {
    if (/api\/kif|analysis-v1\.js/.test(r.url())) requests.push(r.url())
  })
  await page.goto("/")
  await expect(page.locator("#home button")).toHaveText([
    "検討する",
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
  await expect(f.locator("[name=file]").first()).toHaveValue("")
})

test("検討中の棋譜と手番をホーム経由で再開する", async ({ page }) => {
  await page.goto("/?example=opening")
  await expect(page.locator("#ply")).toHaveValue("3")
  await page.click("#prev")
  await expect(page.locator("#ply")).toHaveValue("2")
  await page.click("#workspace .home-link")
  await page.click("#study")
  await expect(page.locator("#sources button:visible").first()).toHaveText("続きから")
  await page.click("#scanOpen")
  await page.click("#scan .home-link")
  await page.click("#resume")
  await expect(page.locator("#ply")).toHaveValue("2")
  await expect(page.locator("#mySide")).toHaveValue("w")
  await page.goto("/?view=choose")
  await expect(page.locator("#resume")).toBeVisible()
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

test("棋譜の途中から局面を保存し、再読み込み後も同じ盤で検討できる", async ({ page }) => {
  await page.goto("/")
  await page.click("#study")
  await expect(page.locator("#sources button:visible")).toHaveText([
    "棋譜を読み込む", "盤面を編集する", "保存した局面から",
  ])
  await page.click("#open")
  await page.fill("#input", "手合割：平手\n手数----指手---------消費時間--\n1 ７六歩(77)\n2 ３四歩(33)\n3 中断")
  await page.click("#load")
  await expect(page.locator("#ply")).toHaveValue("2")
  await page.click("#prev")
  await expect(page.locator("#ply")).toHaveValue("1")
  await expect(page.locator("#mode-title")).toHaveText("検討")
  await expect(page.locator("#practice-here, #switch-mode")).toHaveCount(0)
  const board = page.locator("#board, #near, #far, #turn")
  const before = await board.allTextContents()
  await page.click("#save-position")
  const name = "途中の局面" + Date.now()
  await page.fill("#position-name", name)
  await page.click("#save-form .primary")
  await expect(page.locator("#save-dialog")).not.toBeVisible()
  await page.goto("/")
  await page.click("#study")
  await page.click("#saved")
  await page.getByText(name).click()
  await expect(page.locator("#board .cell").first()).toBeVisible()
  expect(await board.allTextContents()).toEqual(before)
})

test("旧メニューURLは検討の入口に戻り、終盤の例題を再開できる", async ({ page }) => {
  await page.goto("/?view=dojo")
  await expect(page.locator("#selection-title")).toHaveText("検討する")
  await page.click("#open")
  await expect(page.locator("#endgame")).toBeHidden()
  await page.click("#debugExamples summary")
  await page.getByRole("button", { name: "終盤の例題" }).click()
  await expect(page.locator('[data-square="5e"]')).toHaveText("馬")
  const board = page.locator("#board, #near, #far, #turn")
  const before = await board.allTextContents()
  await page.click("#workspace .home-link")
  await page.click("#study")
  await page.click("#resume")
  await expect(page.locator("#mode-title")).toBeVisible()
  expect(await board.allTextContents()).toEqual(before)
})

test("検討手順の途中から再読み込みし、前後移動と本譜への復帰ができる", async ({ page }) => {
  await page.goto("/?example=opening")
  await expect(page.locator("#ply")).toHaveValue("3")
  await page.click("#prev")
  await expect(page.locator("#ply")).toHaveValue("2")
  await page.click('[data-square="2g"]')
  await page.click('[data-square="2f"]')
  const move = page.locator("#ply option:checked")
  await expect(move).toHaveText(/^3手目 ▲２六歩/)
  await page.selectOption("#mySide", "b")
  await page.click('[data-square="3c"]')
  await page.click('[data-square="3d"]')
  await expect(move).toHaveText(/^4手目 △３四歩/)
  await page.click("#prev")
  await expect(move).toHaveText(/^3手目 ▲２六歩/)
  await page.reload()
  await expect(move).toHaveText(/^3手目 ▲２六歩/)
  await expect(page.locator("#mySide")).toHaveValue("b")
  await expect(page.locator('[data-square="3c"]')).toHaveText("歩")
  await page.click("#next")
  await expect(move).toHaveText(/^4手目 △３四歩/)
  await expect(page.locator('[data-square="3d"]')).toHaveText("歩")
  await page.click("#reset")
  await expect(page.locator("#ply")).toHaveValue("2")
  await page.click("#prev")
  await expect(page.locator("#ply")).toHaveValue("1")
  await page.goto("/?example=opening")
  await expect(page.locator("#ply")).toHaveValue("3")
})

test("単一局面の着手と先後を再読み込み後も維持し、形勢を再計算する", async ({ page }) => {
  await page.goto("/?view=study")
  await page.selectOption("#mySide", "w")
  await page.click('[data-square="7g"]')
  await page.click('[data-square="7f"]')
  await expect(page.locator("#branchTitle")).toHaveText("1手目 ▲７六歩")
  await page.reload()
  await expect(page.locator("#branchTitle")).toHaveText("1手目 ▲７六歩")
  await expect(page.locator("#mySide")).toHaveValue("w")
  await expect(page.locator("#outlook")).toHaveText(/%$/, { timeout: 20000 })
  await page.click("#undo")
  await expect(page.locator("#branchTitle")).toHaveText("開始局面")
})

test("自動保存データの破損や書き込み拒否があっても検討できる", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("shogi-study:session:v1", "{")
    Storage.prototype.setItem = () => { throw new Error("storage unavailable") }
  })
  await page.goto("/?view=choose")
  await expect(page.locator("#resume")).toBeHidden()
  await page.goto("/?example=opening")
  await expect(page.locator("#position-message")).toContainText("自動保存できません")
  await page.click("#prev")
  await expect(page.locator("#ply")).toHaveValue("2")
})
