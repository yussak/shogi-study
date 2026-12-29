// closedby="any" 非対応のブラウザでも、枠の外で始まり外で終わった操作だけで閉じる。
for (const dialog of document.querySelectorAll<HTMLDialogElement>(
  'dialog[closedby="any"]:not(#scan)',
)) {
  if (Reflect.has(dialog, "closedBy")) continue
  let outside = false
  const backdrop = (event: MouseEvent) => {
    const { left, top, right, bottom } = dialog.getBoundingClientRect()
    return (
      event.target === dialog &&
      (event.clientX < left ||
        event.clientX > right ||
        event.clientY < top ||
        event.clientY > bottom)
    )
  }
  dialog.addEventListener("pointerdown", (event) => {
    outside = backdrop(event)
  })
  dialog.addEventListener("click", (event) => {
    if (outside && backdrop(event)) dialog.close()
    outside = false
  })
}
export {}
