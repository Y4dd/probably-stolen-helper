// Display helpers for the power-monitor rows and the generator bar.
import { chargeAfter, nightsUntilEmpty, nightsUntilIntegrity, type Machine } from './projection'
import { CATALOG } from '../bay/model'
import { partColor } from '../bay/parts'
import { ENTRIES } from '../reference/data'
import { SOON_NIGHTS, type Severity } from './simulate'

export const PIPS = 10

/** Battery pips lit now and by morning (out of PIPS); a dead battery or zero capacity lights none. */
export function pips(m: Machine): { now: number; morning: number } {
  if (!(m.capacity > 0)) return { now: 0, morning: 0 }
  const lit = (kj: number) => Math.ceil((Math.min(m.capacity, Math.max(0, kj)) / m.capacity) * PIPS)
  return { now: lit(m.charge), morning: m.draw === null ? lit(m.charge) : lit(chargeAfter(m, 1)) }
}

/** The big figure, matching statusText: nights until empty, '!' for tonight, '?' when the draw is unknown, '∞' when it never empties. */
export function nightsFigure(m: Machine): string {
  if (m.draw === null) return '?'
  const n = nightsUntilEmpty(m)
  return n === null ? '∞' : n <= 1 ? '!' : String(n)
}

/** Colour of the generator bar: red when the store loses power tonight or already has, orange within a week. */
export function generatorSeverity(integrity: number, loss: number, threshold: number): Severity {
  const n = nightsUntilIntegrity(integrity, loss, threshold)
  if (n === null) return 'ok'
  return n <= 1 ? 'tonight' : n <= SOON_NIGHTS ? 'soon' : 'ok'
}

/** True when two machine lists hold the same machines with the same numbers. */
export const sameMachines = (a: Machine[], b: Machine[]) => JSON.stringify(a) === JSON.stringify(b)

/**
 * The Bay's part colour for a machine, matched by name through the Bay catalog, then the Reference entries,
 * so a Furnace here is the same colour as on the Bay.
 */
export function machineColor(name: string): string {
  const n = name.trim().toLowerCase()
  const id = CATALOG.find((c) => c.name.toLowerCase() === n)?.catalogId ?? ENTRIES.find((e) => e.name.toLowerCase() === n)?.id
  return partColor(id ?? n) // unknown names still get a steady colour of their own
}
