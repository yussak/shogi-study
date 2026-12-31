import { setup } from "./setup.ts"

const action = process.argv[2]
if (action !== "migrate" && action !== "seed") throw Error("migrate または seed を指定してください")
if (!process.env.DATABASE_URL) throw Error("DATABASE_URL を設定してください")
await setup(process.env.DATABASE_URL, action)
