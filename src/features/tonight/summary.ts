// Tonight: one read-only picture of the player's night, derived from the other tabs' localStorage keys.
// Missing or corrupt keys give an empty state (null / []) so the view can teach the next step. Never writes.
import { isExample, normalizeStore, scoreBay, STORE_KEY } from '../bay/model'
import { inventoryAmounts, isEntry, migrateList, shoppingList, type ShopRow } from '../chemicals/calc'
import { SEED_RECIPES, type Recipe } from '../chemicals/recipes'
import { EXPLODE_THRESHOLD, reactorLoss, STORE_POWER_THRESHOLD, type Machine } from '../energy/projection'
import { generatorText, status, statusText, worstFirst, type Status } from '../energy/simulate'
import { readSaveRecord, SAVE_KEY, type SaveRecord } from '../../lib/save/apply'

type Get = (key: string) => string | null

export type Tonight = {
  save: SaveRecord | null
  /** null = nothing planned in Chemicals; [] = planned and you have everything. */
  buy: ShopRow[] | null
  bay: { name: string; kj: number; example: boolean } | null
  /** Worst battery first; null = no machines in Energy. */
  battery: { name: string; text: string; kind: Status["kind"]; urgent: boolean; draw: number | null } | null
  generator: { storePower: string; explodes: string } | null
  inventory: { lines: number; count: number; value: number } | null
}

function read(get: Get, key: string): unknown {
  try {
    const raw = get(key)
    return raw === null ? undefined : JSON.parse(raw)
  } catch {
    return undefined
  }
}

const finite = (...v: unknown[]) => v.every((n) => typeof n === 'number' && Number.isFinite(n))

function buyList(get: Get): ShopRow[] | null {
  const stored = read(get, 'chemicals:list')
  const oldSelected = read(get, 'chemicals:selected')
  // Only a list the player saved (or a wave-1 selection) counts; the Chemicals tab's starter example does not.
  if (!Array.isArray(stored) && typeof oldSelected !== 'string') return null
  const rawRecipes = read(get, 'chemicals:recipes')
  const recipes = Array.isArray(rawRecipes) ? (rawRecipes as Recipe[]) : SEED_RECIPES
  const list = migrateList(stored, oldSelected, read(get, 'chemicals:target'), recipes).filter(isEntry)
  if (!list.length) return null
  const onHand = read(get, 'chemicals:onHand')
  const overrides = onHand && typeof onHand === 'object' ? (onHand as Record<string, number | null>) : {}
  return shoppingList(recipes, list, inventoryAmounts(read(get, 'inventory:items')), overrides)
    .filter((r) => r.short > 0)
    .sort((a, b) => b.short - a.short)
}

function bay(get: Get): Tonight['bay'] {
  const raw = read(get, STORE_KEY)
  if (raw === undefined) return null
  const store = normalizeStore(raw, () => ({ bays: [], active: 0 }))
  const b = store.bays[store.active]
  return b ? { name: b.name, kj: scoreBay(b).kj, example: isExample(b) } : null
}

function battery(get: Get): Tonight['battery'] {
  const raw = read(get, 'energy:machines')
  const ms = (Array.isArray(raw) ? raw : []).filter(
    (m): m is Machine => !!m && typeof m.name === 'string' && finite(m.capacity, m.charge, m.received) && (m.draw === null || finite(m.draw)),
  )
  const worst = worstFirst(ms)[0]
  if (!worst) return null
  const s = status(worst)
  return { name: worst.name, text: statusText(s), kind: s.kind, urgent: s.kind === 'tonight' || s.kind === 'soon', draw: worst.draw }
}

function generator(get: Get): Tonight['generator'] {
  const r = read(get, 'energy:reactor') as Record<string, unknown> | undefined
  if (!r || !finite(r.integrity, r.baseLoss, r.upgrades)) return null
  const loss = reactorLoss(r.baseLoss as number, r.upgrades as number)
  const integrity = r.integrity as number
  return {
    storePower: generatorText(integrity, loss, STORE_POWER_THRESHOLD),
    explodes: generatorText(integrity, loss, EXPLODE_THRESHOLD),
  }
}

function inventory(get: Get): Tonight['inventory'] {
  const raw = read(get, 'inventory:items')
  if (!Array.isArray(raw) || !raw.length) return null
  let count = 0, value = 0
  for (const it of raw) {
    if (!it || !finite(it.quantity)) continue
    count += Math.max(0, it.quantity)
    if (finite(it.unitValue)) value += Math.max(0, it.quantity) * it.unitValue
  }
  return { lines: raw.length, count, value }
}

export function summarize(get: Get): Tonight {
  return {
    save: readSaveRecord(get(SAVE_KEY)),
    buy: buyList(get),
    bay: bay(get),
    battery: battery(get),
    generator: generator(get),
    inventory: inventory(get),
  }
}

/** "just now", "5 minutes ago", "3 hours ago", "2 days ago". */
export function ago(then: number, now: number): string {
  const min = Math.floor((now - then) / 60000)
  if (min < 1) return 'just now'
  const [n, unit] = min < 60 ? [min, 'minute'] : min < 1440 ? [Math.floor(min / 60), 'hour'] : [Math.floor(min / 1440), 'day']
  return `${n} ${unit}${n === 1 ? '' : 's'} ago`
}
