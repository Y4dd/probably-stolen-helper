// Tonight's status per machine and a night-by-night simulation, built on projection.ts.
import { chargeAfter, netPerNight, nightsUntilEmpty, nightsUntilIntegrity, type Machine } from './projection'

export type Status =
  | { kind: 'tonight' } // empty by morning (or already empty)
  | { kind: 'soon'; nights: number } // runs dry within a week
  | { kind: 'ok'; nights: number } // runs dry, but not this week
  | { kind: 'self' } // gets at least what it uses

export const SOON_NIGHTS = 7

export function status(m: Machine): Status {
  const n = nightsUntilEmpty(m)
  if (n === null) return { kind: 'self' }
  if (n <= 1) return { kind: 'tonight' }
  return n <= SOON_NIGHTS ? { kind: 'soon', nights: n } : { kind: 'ok', nights: n }
}

export function statusText(s: Status): string {
  switch (s.kind) {
    case 'tonight': return 'Runs dry tonight'
    case 'soon': return `Runs dry in ${s.nights} nights`
    case 'ok': return `OK (${s.nights} nights)`
    case 'self': return 'Self-sustaining'
  }
}

/** Worst first: fewest nights until empty, then biggest net loss; self-sustaining last. Stable otherwise. */
export function worstFirst(ms: Machine[]): Machine[] {
  const key = (m: Machine) => nightsUntilEmpty(m) ?? Infinity
  return [...ms].sort((a, b) => key(a) - key(b) || netPerNight(a) - netPerNight(b))
}

export interface Night {
  night: number // 1 = after tonight
  charges: Record<string, number> // machine id -> kJ in the morning
  dry: string[] // ids that hit 0 this night (were above 0 the night before)
  integrity: number
}

/** Steps `nights` nights: each machine gets its net change capped to [0, max]; the generator loses `loss` integrity, floored at 0. */
export function simulate(ms: Machine[], integrity: number, loss: number, nights: number): Night[] {
  const out: Night[] = []
  let cur = ms
  let integ = Math.max(0, integrity)
  for (let i = 1; i <= nights; i++) {
    const next = cur.map((m) => ({ ...m, charge: chargeAfter(m, 1) }))
    integ = Math.max(0, integ - Math.max(0, loss))
    out.push({
      night: i,
      charges: Object.fromEntries(next.map((m) => [m.id, m.charge])),
      dry: next.filter((m, j) => m.charge === 0 && chargeAfter(cur[j], 0) > 0).map((m) => m.id),
      integrity: integ,
    })
    cur = next
  }
  return out
}

/** Nights until the generator stops powering the store / explodes, as plain text. */
export function generatorText(integrity: number, loss: number, threshold: number): string {
  const n = nightsUntilIntegrity(integrity, loss, threshold)
  if (n === null) return 'never'
  if (n === 0) return 'now'
  return n === 1 ? 'tonight' : `in ${n} nights`
}
