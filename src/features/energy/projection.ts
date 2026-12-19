// Energy projections. Order of charge vs draw within a night isn't documented,
// so we apply the net change once per night and clamp to [0, capacity].

export interface Machine {
  id: string
  name: string
  capacity: number // kJ
  charge: number // kJ now
  draw: number | null // kJ per night; null = unknown (use status(), which reports it, rather than the raw numbers)
  received: number // kJ per night from PowerBlocs, reactor, eels, self-charging cell...
  measured?: boolean // charge and capacity read from the save, not assumed full
}

// shortcut: unknown draw counts as 0 here so the maths stays finite; status() and the UI flag it as unknown.
export const netPerNight = (m: Pick<Machine, 'draw' | 'received'>) => m.received - (m.draw ?? 0)

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Charge after `nights` nights, capped at capacity and floored at 0. */
export function chargeAfter(m: Machine, nights: number): number {
  const net = netPerNight(m)
  let c = clamp(m.charge, 0, m.capacity)
  for (let i = 0; i < nights; i++) c = clamp(c + net, 0, m.capacity)
  return c
}

/** Nights until the battery hits 0, or null when it never empties (net >= 0). */
export function nightsUntilEmpty(m: Machine): number | null {
  const net = netPerNight(m)
  if (net >= 0) return null
  return Math.ceil(clamp(m.charge, 0, m.capacity) / -net)
}

/** Nights until the battery is full, or null when it never fills (net <= 0 and not already full). */
export function nightsUntilFull(m: Machine): number | null {
  const c = clamp(m.charge, 0, m.capacity)
  if (c >= m.capacity) return 0
  const net = netPerNight(m)
  return net > 0 ? Math.ceil((m.capacity - c) / net) : null
}

// Reactor ("generator") thresholds, see data.ts for sources.
export const STORE_POWER_THRESHOLD = 25
export const EXPLODE_THRESHOLD = 0

/** Nights until integrity <= threshold. 0 if already there; null if it never drops (loss <= 0). */
export function nightsUntilIntegrity(integrity: number, lossPerNight: number, threshold: number): number | null {
  if (integrity <= threshold) return 0
  if (lossPerNight <= 0) return null
  return Math.ceil((integrity - threshold) / lossPerNight)
}

/** Effective nightly integrity loss: base minus 1 per Electronic Parts upgrade, never below 0. */
export const reactorLoss = (baseLoss: number, upgrades: number) => Math.max(0, baseLoss - upgrades)

/** kJ/night the reactor gives adjacent batteries: 1 at 0-4 upgrades, 2 at 5-9, 3 at 10-14, 4 at 15+. */
export const reactorOutput = (upgrades: number) => clamp(Math.floor(upgrades / 5) + 1, 1, 4)
