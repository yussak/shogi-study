// 検討画面の裏にある iframe では visibilitychange だけでは閉じたことが分からない。
export function createTimer(onTick: (ms: number) => void) {
  const dialog = window.frameElement?.closest("dialog")
  let accumulated = 0
  let since: number | null = null
  let running = false
  function elapsed() {
    return accumulated + (since === null ? 0 : performance.now() - since)
  }
  function sync() {
    if (running && !document.hidden && (!dialog || dialog.open)) {
      since ??= performance.now()
    } else {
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
  setInterval(() => {
    if (since !== null) onTick(elapsed())
  }, 1000)
  return {
    start() {
      accumulated = 0
      since = null
      running = true
      sync()
    },
    stop() {
      running = false
      sync()
      return Math.round(accumulated / 10) * 10
    },
    elapsed,
  }
}

export function duration(ms: number, precise = true) {
  const seconds = Math.floor(ms / 1000)
  const pad = (n: number) => String(n).padStart(2, "0")
  return (
    pad(Math.floor(seconds / 60)) +
    ":" +
    pad(seconds % 60) +
    (precise ? "." + pad(Math.floor((ms % 1000) / 10)) : "")
  )
}
