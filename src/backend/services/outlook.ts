import type { Facts } from "../../shared/types/contracts.ts"
import { lineEvidence, outlookFacts } from "../domain/outlook.ts"
import type { Study } from "./game.ts"

export function describeOutlook(
  { branch }: Study,
  moves: string[],
  line: string[],
): Facts | undefined {
  let events
  try {
    events = lineEvidence(branch.position, line)
  } catch {
    return undefined
  }
  return { ...outlookFacts(branch.position, moves), events }
}
