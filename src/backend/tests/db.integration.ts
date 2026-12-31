import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import test from "node:test"
import postgres from "postgres"
import { setup } from "../db/setup.ts"
import { developmentOwner } from "../db/schema.ts"
import { positionRepository } from "../db/positions.ts"
import { positionRoutes } from "../routes/positions.ts"

await test("初期化の再実行、局面の再送と所有者の分離", async () => {
  if (!process.env.TEST_DATABASE_URL) throw Error("TEST_DATABASE_URL が必要です")
  const url = new URL(process.env.TEST_DATABASE_URL)
  const admin = postgres(url.href, { max: 1 })
  const name = "shogi_test_" + randomUUID().replaceAll("-", "")
  try {
    await admin`create database ${admin(name)}`
    url.pathname = "/" + name
    const client = postgres(url.href)
    try {
      await setup(url.href, "migrate")
      await setup(url.href, "seed")
      await client`update saved_positions set name = '変更済み'`
      await setup(url.href, "migrate")
      await setup(url.href, "seed")
      const owner = positionRepository(client, developmentOwner)
      const initial = await owner.list()
      assert.equal(initial.length, 1)
      assert.equal(initial[0]?.name, "変更済み")
      const otherId = randomUUID()
      await client`insert into users (id, name) values (${otherId}, '別ユーザー')`
      const other = positionRepository(client, otherId)
      const app = positionRoutes(owner)
      const entry = { name: "局面", side: "w", sfen: initial[0]?.sfen, ownerId: otherId }
      const path = "/" + randomUUID()
      const put = (body: unknown) => app.request(path, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      })
      assert.equal((await put({ ...entry, side: "x" })).status, 400)
      assert.equal((await put({ ...entry, sfen: "invalid" })).status, 400)
      assert.equal((await put(entry)).status, 204)
      assert.equal((await put(entry)).status, 204)
      assert.equal((await put({ ...entry, name: "別の局面" })).status, 409)
      assert.deepEqual(await other.list(), [])
      await positionRoutes(other).request(path, { method: "DELETE" })
      assert.equal((await owner.list()).length, 2)
      assert.equal((await app.request(path, { method: "DELETE" })).status, 204)
      assert.deepEqual(await owner.list(), initial)
    } finally {
      await client.end()
      await admin`drop database ${admin(name)}`
    }
  } finally {
    await admin.end()
  }
})
