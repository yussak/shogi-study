import { defineConfig } from "vitest/config"

export default defineConfig(({ mode }) => ({
  test: {
    tags: [{ name: "tsume-five", timeout: mode === "coverage" ? 30000 : undefined }],
    coverage: {
      provider: "v8",
      reportOnFailure: true,
      include: ["src/**/*.ts"],
      exclude: ["**/*.test.ts", "**/*.d.ts", "src/shared/tsume{,One,Five}.ts"],
      reportsDirectory: "coverage/vitest",
      reporter: ["text-summary", "html", "json-summary"],
    },
  },
}))
