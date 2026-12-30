import { defineConfig } from "@playwright/test"
import base, { webServer } from "./playwright.config.ts"

export default defineConfig({
  ...base,
  metadata: { coverage: true },
  webServer: { ...webServer, command: "node scripts/coverage-server.ts" },
  globalSetup: "./e2e/coverage.ts",
  reporter: [["list"], ["json", { outputFile: "coverage/e2e/scenarios.json" }]],
})
