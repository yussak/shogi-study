import { analyze } from "./engine.ts"
console.log(JSON.stringify(await analyze(), null, 2))
