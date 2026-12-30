import { CoverageReport } from "monocart-coverage-reports"

export const report = new CoverageReport({
  outputDir: "coverage/e2e/code",
  reports: ["v8", "console-summary", "v8-json"],
  entryFilter: entry => /\/assets\/.*\.js$/.test(entry.url),
  sourceFilter: path => /(^|\/)src\/frontend\/.*\.ts$/.test(path),
})

export default function setup() {
  report.cleanCache()
  return async () => {
    const result = await report.generate()
    if (!result?.files.length) throw new Error("No frontend coverage collected")
  }
}
