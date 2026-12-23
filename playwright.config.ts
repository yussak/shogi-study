import { defineConfig } from "@playwright/test"

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:3123",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
    viewport: { width: 390, height: 844 },
  },
  webServer: {
    command: "node src/server.ts",
    env: { PORT: "3123", HOST: "127.0.0.1" },
    url: "http://127.0.0.1:3123",
  },
})
