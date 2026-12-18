// Every Machine Bay as one: bays sit side by side with an empty column between them, so no item touches across
// bays and PowerBlocs still only charge what is in their own bay. Readers that sum the whole shop use this.
import { STORE_KEY, normalizeStore, type Bay } from '../features/bay/model'

export function combineBays(bays: Bay[]): Bay | null {
  if (bays.length < 2) return bays[0] ?? null
  let x0 = 0
  const items = bays.flatMap((b) => {
    const at = x0
    x0 += b.w + 1
    return b.items.map((it) => ({ ...it, uid: `${at}:${it.uid}`, x: it.x + at }))
  })
  // the Commercial Grade PSU is a shop service, so any bay that has it speaks for all
  return { name: bays.map((b) => b.name).join(' + '), w: x0 - 1, h: Math.max(...bays.map((b) => b.h)), items, ...(bays.some((b) => b.psu) && { psu: true }) }
}

/** Every stored bay as one, or null when none is stored or it can't be read. */
export function readAllBays(get: (key: string) => string | null): Bay | null {
  try {
    const raw = get(STORE_KEY)
    if (raw === null) return null
    return combineBays(normalizeStore(JSON.parse(raw), () => ({ bays: [], active: 0 })).bays)
  } catch {
    return null
  }
}
