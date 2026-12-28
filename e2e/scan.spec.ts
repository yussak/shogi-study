import { expect, test } from "@playwright/test"
import { sample, positions } from "./scan-fixture"

test("盤面の検出と照合（再現画像）", async ({ page }) => {
  await page.goto("/?mode=dojo")
  for (const [index, width] of [
    [0, 576],
    [1, 576],
    [0, 922],
  ]) {
    const buffer = await sample(page, index, width)
    const codes = await page.evaluate(async (b64) => {
      const path = "/recognize.js"
      const { recognize } = await import(path)
      const { cells } = await recognize(
        new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]),
      )
      return cells.map((c: { code: string }) => c.code || ".")
    }, buffer.toString("base64"))
    const errors = positions[index].flatMap((expected, i) =>
      codes[i] === expected ? [] : [i + " " + expected + "→" + codes[i]],
    )
    console.log(index, width, 81 - errors.length, errors)
    expect.soft(errors.length).toBeLessThanOrEqual(4)
  }
})

for (const index of [0, 1]) {
  test(
    "再現画像" + (index + 1) + "を修正し、持ち駒を入力して解析",
    async ({ page }) => {
      await page.goto("/?mode=dojo")
      await page.click("#scanOpen")
      const requests: string[] = []
      page.on("request", (r) => {
        if (r.method() === "POST") requests.push(r.postData() || "")
      })
      await page.locator("#scanFile").setInputFiles({
        name: "board.jpg",
        mimeType: "image/jpeg",
        buffer: await sample(page, index),
      })
      await page.waitForSelector("#original canvas", { state: "attached" })
      const cells = page.locator("#scanBoard button")
      await expect(cells).toHaveCount(81)
      const piece = cells.nth(index ? 0 : 1)
      const label = await piece.getAttribute("aria-label")
      await piece.click()
      await piece.click()
      await expect(piece).not.toHaveAttribute("aria-label", label!)
      await piece.click()
      await piece.click()
      await expect(piece).toHaveAttribute("aria-label", label!)
      const hands = index
        ? { "先手 歩": 5, "後手 銀": 1, "後手 桂": 1, "後手 歩": 2 }
        : {
            "先手 銀": 1,
            "先手 桂": 1,
            "先手 香": 1,
            "後手 金": 2,
            "後手 歩": 4,
          }
      await page.click("#editHands")
      for (const [key, n] of Object.entries(hands))
        await page
          .getByLabel(key.replace(" ", "の持ち駒 "))
          .selectOption(String(n))
      await page.click("#doneHands")
      expect(requests).toHaveLength(0)
      await page.click("#startScan")
      await expect(page.locator("#scan")).toBeHidden()
      await expect(page.locator("#near")).toContainText(index ? "歩5" : "銀")
      await expect(page.locator("#far")).toContainText(index ? "歩2" : "歩4")
      await page.click("#analyze")
      await expect(page.locator(".pick").first()).toBeVisible({
        timeout: 15000,
      })
    },
  )
}

test("読み取れない画像、初期配置、キャンセルとモード切替", async ({ page }) => {
  await page.goto("/")
  await expect(page.locator("#scanOpen")).toBeHidden()
  await page.click("#dojo")
  await page.click("#scanOpen")
  await page.locator("#scanFile").setInputFiles({
    name: "bad.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("bad"),
  })
  await expect(page.locator("#scanStatus")).toContainText("開けません")
  await expect(page.locator("#scanBoard span")).toHaveCount(40)
  await page.mouse.click(2, 2)
  await expect(page.locator("#scan")).toBeHidden()
  await expect(page.locator('[data-square="5e"]')).toHaveText("馬")
})

test("手動配置は初期の40枚だけを使い、後手番では応手を待つ", async ({
  page,
}) => {
  await page.goto("/?mode=dojo")
  await page.click("#scanOpen")
  const cells = page.locator("#scanBoard button")
  await expect(page.locator("#editHands")).toBeHidden()
  await cells.nth(40).click()
  await expect(page.locator("#piecePicker")).toBeHidden()
  await expect(cells.nth(40)).toBeEmpty()
  await expect(page.locator("#scanBoard span")).toHaveCount(40)
  await page.selectOption("#scanSide", "後手")
  await page.click("#startScan")
  await expect(page.locator("#turn")).toHaveText("相手の番")
  await expect(page.locator("#aiReply")).toBeEnabled()
  await expect(page.locator("#matta")).toBeDisabled()
})

test("玉を金と読み違えたときは先後の対応を使い、同じ側に複数の玉を置かない", async ({
  page,
}) => {
  await page.goto("/?mode=dojo")
  const result = await page.evaluate(async () => {
    const path = "/recognize.js"
    const { resolveKings } = await import(path)
    const cell = (
      index: number,
      code: string,
      k: number,
      K: number,
      alt: number,
      facing: number,
      feature: number[],
    ) => ({
      index,
      code,
      scores: new Map([
        ["K", K],
        ["k", k],
        ["G", alt],
      ]),
      alternative: "G",
      facing,
      feature: new Float32Array(feature),
      provisional: false,
    })
    const cells = [
      cell(5, "k", 0.95, 0.4, 0.7, -1, [1, 0]),
      cell(30, "G", 0.4, 0.78, 0.8, 1, [0, 1]),
      cell(73, "G", 0.4, 0.79, 0.8, 1, [1, 0]),
    ]
    resolveKings(cells)
    const duplicate = [
      cell(0, "K", 0.4, 0.84, 0.8, 1, [1, 0]),
      cell(80, "K", 0.4, 0.95, 0.7, 1, [0, 1]),
    ]
    resolveKings(duplicate)
    return [
      cells.map((c) => c.code),
      cells[1].provisional,
      duplicate.map((c) => c.code),
    ]
  })
  expect(result).toEqual([["k", "K", "G"], true, ["G", "K"]])
})

test("玉の重複は枚数を表示し、元画像の候補から修正できる", async ({ page }) => {
  await page.goto("/?mode=dojo")
  await page.click("#scanOpen")
  await page.setInputFiles("#scanFile", {
    name: "board.jpg",
    mimeType: "image/jpeg",
    buffer: await sample(page, 0),
  })
  await page.waitForSelector("#original canvas", { state: "attached" })
  const cells = page.locator("#scanBoard button")
  await cells.nth(0).click()
  await page.click('[data-code="K"]')
  await expect(page.locator("#kingHints")).toContainText("先手の玉が2枚")
  await page.click("#startScan")
  await expect(page.locator("#scanError")).toContainText("９一・７八")
  await page.locator("#kingHints button").filter({ hasText: "９一" }).click()
  await page.click("#emptySquare")
  await expect(page.locator("#kingHints")).toBeEmpty()
})

test("異なる字形の玉を修正後、別の局面でも同じ見本で照合する", async ({
  page,
}) => {
  await page.goto("/?mode=dojo")
  // An intentionally unfamiliar glyph pair isolates matching from the built-in fonts.
  const scans = [
    await sample(page, 0, 576, "大王"),
    await sample(page, 1, 576, "大王"),
  ]
  const result = await page.evaluate(
    async (inputs) => {
      const path = "/recognize.js"
      const { recognize, rememberCorrections } = await import(path)
      const files = inputs.map(
        (b64) => new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]),
      )
      const first = await recognize(files[0])
      const next = async () => {
        const { cells } = await recognize(files[1])
        return [cells[64].code, cells[17].code]
      }
      const before = await next()
      Object.assign(first.cells[65], { code: "K", edited: true })
      rememberCorrections(first.cells)
      return { before, after: await next() }
    },
    scans.map((buffer) => buffer.toString("base64")),
  )
  expect(result.before).not.toEqual(["K", "k"])
  expect(result.after).toEqual(["K", "k"])
})

test("編集を開くと平手が表示され、対局と同じ駒を選んで移動できる", async ({
  page,
}) => {
  await page.goto("/?mode=dojo")
  await page.click("#scanOpen")
  await expect(page.locator("#initialBoard, #blankBoard")).toHaveCount(0)
  await expect(page.locator("#scanNote")).toBeEmpty()
  await expect(page.locator("#scanFiles")).toHaveText("９８７６５４３２１")
  await expect(page.locator("#scanRanks")).toHaveText("一二三四五六七八九")
  await expect(page.locator("#scanBoard .cell.away span")).toHaveCount(20)
  await expect(page.locator("#scanBoard .cell:not(.away) span")).toHaveCount(20)
  const style = (id: string) =>
    page.locator(id).evaluate((el) => {
      const piece = getComputedStyle(el.querySelector(".away span")!)
      return [
        getComputedStyle(el).backgroundImage,
        getComputedStyle(el.querySelector(".cell")!).border,
        piece.clipPath,
        piece.backgroundImage,
        piece.transform,
      ]
    })
  expect(await style("#scanBoard")).toEqual(await style("#board"))
  await expect(page.locator("#scanBoard .uncertain")).toHaveCount(0)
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
  await page.goto("/?mode=dojo")
  await page.click("#scanOpen")
  const cells = page.locator("#scanBoard button")
  const tap = (i: number) => cells.nth(i).click()
  const near = page.locator("#blackHand .tray")
  const far = page.locator("#whiteHand .tray")
  await expect(near).toBeEmpty()
  await expect(far).toBeEmpty()
  await tap(54)
  await tap(54)
  await expect(page.locator("#piecePicker")).toBeHidden()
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
  await expect(page.locator("#editHands")).toBeHidden()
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
  await page.selectOption("#scanSide", "後手")
  await far.locator("button").click()
  await page.click("#resetBoard")
  await expect(far).toBeEmpty()
  await expect(near).toBeEmpty()
  await expect(page.locator("#scanSide")).toHaveValue("先手")
  await expect(page.locator("#scanBoard span")).toHaveCount(40)
  await expect(cells.nth(70)).toHaveAttribute("aria-label", "２八先手飛車")
  await expect(page.locator("#scan .chosen, #scanBoard .last-from")).toHaveCount(0)
  await tap(54)
  await tap(18)
  await page.click("#startScan")
  await expect(page.locator("#near .tray")).toHaveText("歩")
  await expect(page.locator("#far .tray")).toBeEmpty()
})

test("スクショ上の駒取りと初期配置への復帰", async ({ page }) => {
  await page.goto("/?mode=dojo")
  await page.click("#scanOpen")
  await page.setInputFiles("#scanFile", {
    name: "board.jpg",
    mimeType: "image/jpeg",
    buffer: await sample(page, 0),
  })
  await page.waitForSelector("#original canvas", { state: "attached" })
  const cells = page.locator("#scanBoard button")
  await expect(page.locator("#editHands")).toBeVisible()
  await cells.nth(0).click()
  await page.click('[data-code="P"]')
  await expect(cells.nth(0)).toHaveText("と")
  await cells.nth(66).click()
  await cells.nth(58).click()
  await expect(page.locator("#blackHand .tray")).toHaveText("角")
  await page.click("#resetBoard")
  await expect(page.locator("#originalDetails")).toBeHidden()
  await expect(page.locator("#editHands")).toBeHidden()
  await cells.nth(40).click()
  await expect(page.locator("#piecePicker")).toBeHidden()
  await expect(page.locator("#blackHand .tray")).toBeEmpty()
  await expect(page.locator("#scanBoard span")).toHaveCount(40)
})

test("再タップで先後を保って成・不成を切り替え、玉と金は変えない", async ({
  page,
}) => {
  await page.goto("/?mode=dojo")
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

test("玉がない画像では枚数を表示し検討を開始しない", async ({ page }) => {
  await page.goto("/?mode=dojo")
  await page.click("#scanOpen")
  await page.setInputFiles("#scanFile", {
    name: "missing.jpg",
    mimeType: "image/jpeg",
    buffer: await sample(page, 0, 576, "金将"),
  })
  await page.waitForSelector("#original canvas", { state: "attached" })
  await page.locator("#kingHints button").filter({ hasText: "３三" }).click()
  await page.click('[data-code="G"]')
  await expect(page.locator("#kingHints")).toContainText(
    "先手の玉を検出できません",
  )
  await page.click("#startScan")
  await expect(page.locator("#scanError")).toContainText("先手の玉が0枚")
})

test("行き所がない段だけ自動で成り、そこでは不成に戻せない", async ({
  page,
}) => {
  await page.goto("/?mode=dojo")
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
  await page.goto("/?mode=dojo")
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
      await page.goto("/?mode=dojo")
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
    await page.tap("#scanOpen")
    const dialog = page.locator("#scan")
    await expect(dialog.getByRole("button", { name: "閉じる" })).toHaveCount(0)
    await dialog.tap({ position: { x: 6, y: 40 } })
    await expect(dialog).toBeVisible()
    const cells = page.locator("#scanBoard button")
    await cells.nth(54).tap()
    await cells.nth(18).tap()
    await expect(page.locator("#blackHand .tray")).toHaveText("歩")
    await page.selectOption("#scanSide", "後手")
    await page.touchscreen.tap(180, 45)
    await expect(dialog).toBeHidden()
    expect(await study.allTextContents()).toEqual(before)
    await page.tap("#scanOpen")
    await expect(cells.nth(54)).toHaveText("歩")
    await expect(page.locator("#blackHand .tray")).toBeEmpty()
    await expect(page.locator("#scanSide")).toHaveValue("先手")
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
  })
})
