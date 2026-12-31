export type Snapshot = { sfen: string; side: string }
export type Saved = Snapshot & { id: string; name: string; date: string }
type Row = Omit<Saved, "date"> & { createdAt: string; legacyDate: string | null }
const key = "shogi-study:positions:v1"
const endpoint = "/api/positions"

function local(): Saved[] {
  const items = JSON.parse(localStorage.getItem(key) ?? "[]")
  if (!Array.isArray(items)) throw Error()
  if (items.some(item => !item.id)) {
    for (const item of items) item.id ||= crypto.randomUUID()
    write(items)
  }
  return items
}

function write(items: Saved[]) {
  localStorage.setItem(key, JSON.stringify(items))
}

async function request(path: string, options?: RequestInit) {
  const response = await fetch(endpoint + path, { signal: AbortSignal.timeout(15000), ...options })
  if (!response.ok || (options?.method && response.status !== 204)) throw Error()
  return response
}

export async function library() {
  const { entries }: { entries: Row[] | null } = await (await request("")).json()
  if (entries === null) return { remote: false, items: local() }
  return {
    remote: true,
    items: entries.map(row => ({
      ...row, date: row.legacyDate ?? new Date(row.createdAt).toLocaleString("ja-JP"),
    })),
  }
}

async function upload(item: Saved, legacyDate?: string) {
  await request("/" + encodeURIComponent(item.id), {
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: item.name, sfen: item.sfen, side: item.side, legacyDate }),
  })
}

export async function savePosition(entry: Saved) {
  const { remote } = await (await request("/mode")).json()
  if (typeof remote !== "boolean") throw Error()
  if (remote) await upload(entry)
  else write([entry, ...local().filter(item => item.id !== entry.id)])
  return remote
}

export async function removePosition(id: string, remote: boolean) {
  if (remote) await request("/" + encodeURIComponent(id), { method: "DELETE" })
  else write(local().filter(item => item.id !== id))
}

export function pendingCount() {
  return local().length
}

export async function migratePositions() {
  // Assign IDs before the first request. Keep the original date and newest-first order.
  for (const item of local().reverse()) {
    await upload(item, item.date)
    write(local().filter(entry => entry.id !== item.id))
  }
}
