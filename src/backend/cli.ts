import { analyze } from "./engine/engine.ts"
console.log(JSON.stringify(await analyze(), null, 2))
