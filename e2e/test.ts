import { test as base } from "@playwright/test"

export { expect, type Page } from "@playwright/test"

export const test = base.extend({
  page: async ({ page }, use, info) => {
    if (!info.project.metadata.coverage) return use(page)
    const { report } = await import("./coverage.ts")
    await page.coverage.startJSCoverage({ resetOnNavigation: false })
    try {
      await use(page)
    } finally {
      await report.add(await page.coverage.stopJSCoverage())
    }
  },
})
