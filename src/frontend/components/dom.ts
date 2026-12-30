type Controls = {
  library: HTMLDialogElement
  "save-dialog": HTMLDialogElement
  "position-name": HTMLInputElement
  scan: HTMLDialogElement
  modal: HTMLDialogElement
  promotion: HTMLDialogElement
  compareDialog: HTMLDialogElement
  review: HTMLDetailsElement
  debugExamples: HTMLDetailsElement
  mySide: HTMLSelectElement
  editSide: HTMLSelectElement
  ply: HTMLSelectElement
  input: HTMLTextAreaElement
}
type ButtonId =
  | "scanOpen"
  | "middlegame"
  | "load"
  | "endgame"
  | "demo"
  | "undo"
  | "reset"
  | "matta"
  | "prev"
  | "next"
  | "last"
  | "first"
  | "whyButton"
  | "aiReply"
  | "compareRun"
  | "startScan"

export function $<K extends keyof Controls>(id: K): Controls[K]
export function $(id: ButtonId): HTMLButtonElement
export function $(id: string): HTMLElement
export function $(id: string) {
  const element = document.getElementById(id)
  if (!element) throw new Error("Missing element #" + id)
  return element
}

export function message(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

export const span = (text: string) => {
  const s = document.createElement("span")
  s.textContent = text
  return s
}

export function pieceFace(name: string) {
  const piece = span("")
  piece.className = "piece"
  const face = document.createElement("i")
  face.textContent = name
  piece.append(face)
  return piece
}
