import { readFileSync } from "node:fs"
import type { JSONReport, JSONReportSuite, JSONReportTest } from "@playwright/test/reporter"

const report: JSONReport = JSON.parse(readFileSync("coverage/e2e/scenarios.json", "utf8"))

function tests(suite: JSONReportSuite): JSONReportTest[] {
  return [
    ...suite.specs.flatMap(spec => spec.tests),
    ...(suite.suites ?? []).flatMap(tests),
  ]
}

console.table(report.suites.map(suite => {
  const cases = tests(suite)
  const executed = cases.filter(test =>
    test.results.some(result => result.status && result.status !== "skipped"),
  )
  return {
    file: suite.file,
    selected: cases.length,
    executed: executed.length,
    passed: executed.filter(test => test.results.at(-1)?.status === "passed").length,
    flaky: cases.filter(test => test.status === "flaky").length,
  }
}))
