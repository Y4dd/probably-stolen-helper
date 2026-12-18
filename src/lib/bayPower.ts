// The bay's power story in one place, so every page says the same numbers the same way (DESIGN.md "Power words").
// Read-only: composes the Bay's own scoreBay and fedKj; no maths of its own beyond the split of what is left over.
import { fedKj, kjPerBloc, scoreBay, type Bay } from '../features/bay/model'

export type BayPower = {
  /** kJ the bay puts out a night: every PowerBloc contact (the nav figure, the Bay title bar) */
  kj: number
  /** kJ that reaches machines, each capped at what it draws */
  fed: number
  /** kJ the machines draw a night */
  need: number
  /** need - fed, never below 0 */
  short: number
  /** kJ to parts that draw nothing (cells and other parts) */
  toParts: number
  /** kJ to machines past what they draw */
  over: number
}

export function bayPower(bay: Pick<Bay, 'items' | 'psu'>): BayPower {
  const { kj, charged } = scoreBay(bay)
  const { fed, need } = fedKj(bay)
  const per = kjPerBloc(bay)
  let toParts = 0
  for (const it of bay.items) if (!it.need) toParts += (charged.get(it.uid) ?? 0) * per
  return { kj, fed, need, short: Math.max(0, need - fed), toParts, over: kj - fed - toParts }
}

/** "66 kJ a night: 46 to machines, 20 to cells and other parts" — the one line that shows how the total splits. */
export function powerSplit(p: BayPower): string {
  const parts = [`${p.fed} to machines`]
  if (p.toParts) parts.push(`${p.toParts} to cells and other parts`)
  if (p.over) parts.push(`${p.over} past what machines draw`)
  return `${p.kj} kJ a night: ${parts.join(', ')}`
}
