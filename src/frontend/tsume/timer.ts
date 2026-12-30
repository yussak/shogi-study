// 検討画面の裏にある iframe では visibilitychange だけでは閉じたことが分からない。
export function createTimer(onTick: (ms: number) => void, interval = 1000) {
  const dialog = window.frameElement?.closest("dialog")
  let accumulated = 0
  let since: number | null = null
  let running = false
  let ticker: ReturnType<typeof setInterval> | undefined
  function elapsed() {
    return accumulated + (since === null ? 0 : performance.now() - since)
  }
  function sync() {
    if (running && !document.hidden && (!dialog || dialog.open)) {
      since ??= performance.now()
      ticker ??= setInterval(() => onTick(elapsed()), interval)
    } else {
      clearInterval(ticker)
      ticker = undefined
      accumulated = elapsed()
      since = null
    }
  }
  if (dialog)
    new MutationObserver(sync).observe(dialog, {
      attributes: true,
      attributeFilter: ["open"],
    })
  document.addEventListener("visibilitychange", sync)
  return {
    start() {
      accumulated = 0
      since = null
      running = true
      sync()
    },
    resume() {
      running = true
      sync()
    },
    stop() {
      running = false
      sync()
      return Math.floor(accumulated / 1000) * 1000
    },
    elapsed,
  }
}

export function duration(ms: number) {
  const seconds = Math.floor(ms / 1000)
  const pad = (n: number) => String(n).padStart(2, "0")
  return pad(Math.floor(seconds / 60)) + ":" + pad(seconds % 60)
}
