import { runAnalysis } from "./services/analysis.ts"
console.log(JSON.stringify(await runAnalysis(), null, 2))
