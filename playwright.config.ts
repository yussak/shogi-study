import { defineConfig } from "@playwright/test"

const dbUrl = process.env.E2E_DATABASE_URL
if (dbUrl && !/^\/shogi_test_[a-z0-9_]+$/.test(new URL(dbUrl).pathname)) {
  throw Error("E2E専用DBを指定してください")
}

export const webServer = {
  command: "npm start",
  env: { PORT: "3123", HOST: "127.0.0.1", DEV_POSITIONS: dbUrl ? "1" : "0", DATABASE_URL: dbUrl ?? "" },
  url: "http://127.0.0.1:3123",
}

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:3123",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
    viewport: { width: 390, height: 844 },
  },
  webServer,
})
