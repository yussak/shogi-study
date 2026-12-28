import type { Comparison } from "../../shared/types/contracts.ts"
import { compareLines } from "../domain/compare.ts"
import type { Study } from "./game.ts"

export function compareVariations(
  { branch }: Study,
  lines: unknown,
): Comparison | undefined {
  try {
    return compareLines(branch.position, lines)
  } catch {
    return undefined
  }
}
