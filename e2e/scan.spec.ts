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
      await page
        .locator("#scanFile")
        .setInputFiles({
          name: "board.jpg",
          mimeType: "image/jpeg",
          buffer: await sample(page, index),
        })
      const cells = page.locator("#scanBoard button")
      await expect(cells).toHaveCount(81)
      await cells.nth(0).click()
      await page.click('[data-code="K"]')
      await page.click("#startScan")
      await expect(page.locator("#scanError")).toContainText("先手の玉")
      await cells.nth(0).click()
      await page.click(index ? '[data-code="l"]' : "#emptySquare")
      const hands = index
        ? { "先手 歩": 5, "後手 銀": 1, "後手 桂": 1, "後手 歩": 2 }
        : {
            "先手 銀": 1,
            "先手 桂": 1,
            "先手 香": 1,
            "後手 金": 2,
            "後手 歩": 4,
          }
      for (const [key, n] of Object.entries(hands))
        await page
          .getByLabel(key.replace(" ", "の持ち駒 "))
          .selectOption(String(n))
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

test("読み取れない画像、空の盤、キャンセルとモード切替", async ({ page }) => {
  await page.goto("/")
  await expect(page.locator("#scanOpen")).toBeHidden()
  await page.click("#dojo")
  await page.click("#scanOpen")
  await page
    .locator("#scanFile")
    .setInputFiles({
      name: "bad.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("bad"),
    })
  await expect(page.locator("#scanStatus")).toContainText("開けません")
  await page.click("#blankBoard")
  await page.click("#startScan")
  await expect(page.locator("#scanError")).toContainText("玉")
  await page.click("#cancelScan")
  await expect(page.locator('[data-square="5e"]')).toHaveText("馬")
})

test("手動で作った後手番では応手を待ち、二歩を拒否する", async ({ page }) => {
  await page.goto("/?mode=dojo")
  await page.click("#scanOpen")
  await page.click("#blankBoard")
  for (const [index, code] of [
    [0, "k"],
    [80, "K"],
    [31, "P"],
    [40, "P"],
  ] as const) {
    await page.locator("#scanBoard button").nth(index).click()
    await page.click('[data-code="' + code + '"]')
  }
  await page.click("#startScan")
  await expect(page.locator("#scanError")).toContainText("二歩")
  await page.locator("#scanBoard button").nth(40).click()
  await page.click("#emptySquare")
  await page.selectOption("#scanSide", "後手")
  await page.click("#startScan")
  await expect(page.locator("#turn")).toHaveText("相手の番")
  await expect(page.locator("#aiReply")).toBeEnabled()
  await expect(page.locator("#matta")).toBeDisabled()
})
