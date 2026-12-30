import { defineConfig } from "@playwright/test"

export const webServer = {
  command: "npm start",
  env: { PORT: "3123", HOST: "127.0.0.1" },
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
