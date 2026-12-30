import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      reportOnFailure: true,
      include: ["src/**/*.ts"],
      exclude: ["**/*.test.ts", "**/*.d.ts", "src/shared/tsume{,One,Five}.ts"],
      reportsDirectory: "coverage/vitest",
      reporter: ["text-summary", "html", "json-summary"],
    },
  },
})
