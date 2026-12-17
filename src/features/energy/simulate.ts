// Tonight's status per machine and a night-by-night simulation, built on projection.ts.
import { chargeAfter, netPerNight, nightsUntilEmpty, nightsUntilIntegrity, type Machine } from './projection'

export type Status =
  | { kind: 'tonight' } // empty by morning (or already empty)
  | { kind: 'soon'; nights: number } // runs dry within a week
  | { kind: 'ok'; nights: number } // runs dry, but not this week
  | { kind: 'self' } // gets at least what it uses
  | { kind: 'unknown' } // draw not set, so we can't tell

export const SOON_NIGHTS = 7

export function status(m: Machine): Status {
  if (m.draw === null || m.draw === undefined) return { kind: 'unknown' }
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
    case 'unknown': return 'Needs draw'
  }
}

/** Severity for styling: a self-sustaining machine is just 'ok'. */
export type Severity = 'tonight' | 'soon' | 'unknown' | 'ok'
export const severity = (s: Status): Severity => (s.kind === 'self' ? 'ok' : s.kind)

const RANK: Record<Status['kind'], number> = { tonight: 0, soon: 1, unknown: 2, ok: 3, self: 4 }

/**
 * Worst first: runs dry tonight, then within a week, then unknown draw, then OK, then self-sustaining.
 * Within a group: fewest nights until empty, then biggest net loss. Stable otherwise.
 */
export function worstFirst(ms: Machine[]): Machine[] {
  const rank = (m: Machine) => RANK[status(m).kind]
  const nights = (m: Machine) => (m.draw === null ? Infinity : nightsUntilEmpty(m) ?? Infinity)
  return [...ms].sort((a, b) => rank(a) - rank(b) || nights(a) - nights(b) || netPerNight(a) - netPerNight(b))
}

export interface Verdict { severity: Severity; text: string }

/** One line for the top of the tab: the worst thing that happens, plus any machines we can't judge. */
export function verdict(ms: Machine[]): Verdict | null {
  if (ms.length === 0) return null
  const by = (k: Status['kind']) => worstFirst(ms).filter((m) => status(m).kind === k)
  const tonight = by('tonight'), soon = by('soon'), unknown = by('unknown')
  const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)
  const missing = unknown.length > 0
    ? `${unknown.length} ${plural(unknown.length, 'machine has', 'machines have')} no draw set`
    : ''
  let head = ''
  let sev: Severity = 'ok'
  if (tonight.length) {
    const more = tonight.length - 1
    head = more ? `${tonight[0].name} and ${more} more run dry tonight` : `${tonight[0].name} runs dry tonight`
    sev = 'tonight'
  } else if (soon.length) {
    const s = status(soon[0]) as { kind: 'soon'; nights: number }
    head = `${soon[0].name} runs dry in ${s.nights} nights`
    sev = 'soon'
  } else if (unknown.length) {
    return { severity: 'unknown', text: `Can't tell yet: ${missing}` }
  } else {
    const n = ms.length
    head = n === 1 ? `${ms[0].name} makes it through tonight` : `All ${n} machines make it through tonight`
  }
  return { severity: sev, text: missing ? `${head}; ${missing}` : head }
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
  if (n === 0) return 'already'
  return n === 1 ? 'tonight' : `in ${n} nights`
}
