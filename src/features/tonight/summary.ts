// Tonight: one read-only picture of the player's night, derived from the other tabs' localStorage keys.
// Missing or corrupt keys give an empty state (null / []) so the view can teach the next step. Never writes.
import { fedKj, isExample, normalizeStore, scoreBay, STORE_KEY } from '../bay/model'
import { inventoryAmounts, isEntry, migrateList, shoppingList, type ShopRow } from '../chemicals/calc'
import { SEED_RECIPES, type Recipe } from '../chemicals/recipes'
import { EXPLODE_THRESHOLD, reactorLoss, STORE_POWER_THRESHOLD, type Machine } from '../energy/projection'
import { REACTOR } from '../energy/data'
import { generatorText, status, statusText, verdict, worstFirst, type Severity, type Status } from '../energy/simulate'
import { readSaveRecord, SAVE_KEY, type SaveRecord } from '../../lib/save/apply'
import { combineBays } from '../../lib/combineBays'

type Get = (key: string) => string | null

export type Tonight = {
  save: SaveRecord | null
  /** null = nothing planned in Chemicals; [] = planned and you have everything. */
  buy: ShopRow[] | null
  /** short: kJ a night the bay's machines draw beyond what its PowerBlocs give them. */
  bay: { name: string; kj: number; example: boolean; short: number } | null
  /** Worst battery first; null = no machines in Energy. */
  /** nights = nights until it runs dry, only for 'soon' and 'ok'. */
  battery: { name: string; text: string; kind: Status["kind"]; urgent: boolean; draw: number | null; nights: number | null } | null
  /** Batteries that run dry within a week (tonight or soon), all machines, and the second-riskiest battery. */
  risk: { atRisk: number; machines: number; runner: { name: string; text: string } | null } | null
  /** kJ all machines with a draw set use a night; null = no machines, or none has a draw. */
  draw: number | null
  /** Energy's verdict over every machine; null = no machines. */
  power: { severity: Severity; text: string } | null
  /** null = never set (missing, or still Energy's untouched default). */
  generator: { storePower: string; explodes: string; tonight: boolean } | null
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
  const b = combineBays(store.bays)
  if (!b) return null
  const f = fedKj(b.items)
  return { name: b.name, kj: scoreBay(b).kj, example: isExample(b), short: f.need - f.fed }
}

function machines(get: Get): Machine[] {
  const raw = read(get, 'energy:machines')
  return (Array.isArray(raw) ? raw : []).filter(
    (m): m is Machine => !!m && typeof m.name === 'string' && finite(m.capacity, m.charge, m.received) && (m.draw === null || finite(m.draw)),
  )
}

function battery(ms: Machine[]): Tonight['battery'] {
  const worst = worstFirst(ms)[0]
  if (!worst) return null
  const s = status(worst)
  const nights = s.kind === 'soon' || s.kind === 'ok' ? s.nights : null
  return { name: worst.name, text: statusText(s), kind: s.kind, urgent: s.kind === 'tonight' || s.kind === 'soon', draw: worst.draw, nights }
}

function risk(ms: Machine[]): Tonight['risk'] {
  if (!ms.length) return null
  const kinds = ms.map((m) => status(m).kind)
  const second = worstFirst(ms)[1]
  return {
    atRisk: kinds.filter((k) => k === 'tonight' || k === 'soon').length,
    machines: ms.length,
    runner: second ? { name: second.name, text: statusText(status(second)) } : null,
  }
}

function totalDraw(ms: Machine[]): number | null {
  const set = ms.filter((m) => m.draw !== null)
  return set.length ? set.reduce((sum, m) => sum + (m.draw as number), 0) : null
}

function generator(get: Get): Tonight['generator'] {
  const r = read(get, 'energy:reactor') as Record<string, unknown> | undefined
  if (!r || !finite(r.integrity, r.baseLoss, r.upgrades)) return null
  // Energy stores its starting values on first open; those are not the player's numbers.
  if (r.integrity === REACTOR.startIntegrity.value && r.baseLoss === REACTOR.baseLossPerNight.value && r.upgrades === 0) return null
  const loss = reactorLoss(r.baseLoss as number, r.upgrades as number)
  const integrity = r.integrity as number
  const storePower = generatorText(integrity, loss, STORE_POWER_THRESHOLD)
  // 'already' = below the threshold: at least as urgent as 'tonight'
  return { storePower, explodes: generatorText(integrity, loss, EXPLODE_THRESHOLD), tonight: storePower === 'tonight' || storePower === 'already' }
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
  const ms = machines(get)
  return {
    save: readSaveRecord(get(SAVE_KEY)),
    buy: buyList(get),
    bay: bay(get),
    battery: battery(ms),
    risk: risk(ms),
    draw: totalDraw(ms),
    power: verdict(ms),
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

export type Sticker = { text: string; tone: 'danger' | 'warn' | 'ok' | 'info' | 'plain'; filled: boolean }

export type Tone = 'danger' | 'warn' | 'ok' | 'info'
type Step = { label: string; href: string }

/**
 * The night's one-line verdict, its colour, the one next step and its warning stickers, worst first.
 * next = null: either all is well, or (no save loaded) the next step is Load my save. Stickers carry their meaning in text.
 */
export function headline(t: Tonight): { title: string; tone: Tone; next: Step | null; stickers: Sticker[] } {
  const stickers: Sticker[] = []
  const p = t.power
  const noDraw = p?.severity === 'unknown' || (!!p && /no draw set/.test(p.text))
  if (t.generator?.tonight) stickers.push({ text: t.generator.storePower === 'already' ? 'Generator off' : 'Generator stops tonight', tone: 'danger', filled: true })
  if (p?.severity === 'tonight') stickers.push({ text: 'Runs dry tonight', tone: 'danger', filled: true })
  if (p?.severity === 'soon') stickers.push({ text: 'Runs dry soon', tone: 'warn', filled: false })
  if (t.buy?.length) stickers.push({ text: `Buy ${t.buy.length}`, tone: 'warn', filled: false })
  if (noDraw) stickers.push({ text: 'Draw not set', tone: 'info', filled: false })
  if (t.buy && !t.buy.length) stickers.push({ text: 'Stocked', tone: 'ok', filled: false })
  if (p?.severity === 'ok' && !noDraw) stickers.push({ text: 'Power OK', tone: 'ok', filled: false })
  const short = !p && t.bay && !t.bay.example ? t.bay.short : 0 // Energy's own check wins when it has machines
  if (short > 0) stickers.push({ text: `${short} kJ short`, tone: 'warn', filled: false })
  if (!p && !short && (t.save || t.bay)) stickers.push({ text: 'Power not checked', tone: 'info', filled: false })
  if (t.bay?.example) stickers.push({ text: 'Example bay', tone: 'info', filled: false })

  const n = t.buy?.length ?? 0
  const empty = !t.save && !t.buy && !t.inventory && (!t.bay || t.bay.example)
  const energy = (label: string): Step => ({ label, href: '#energy' })
  const [title, tone, next]: [string, Tone, Step | null] =
    t.generator?.tonight ? [t.generator.storePower === 'already' ? 'The generator is too weak to power the store' : 'The generator stops powering the store tonight', 'danger', energy('Check the generator')]
    : p && (p.severity === 'tonight' || p.severity === 'soon') ? [p.text, p.severity === 'tonight' ? 'danger' : 'warn', energy('See your batteries')]
    : n ? [`Buy ${n} ${n === 1 ? 'thing' : 'things'} before you cook`, 'warn', { label: 'Open the shopping list', href: '#chemicals' }]
    : p ? [p.text, noDraw ? 'info' : 'ok', noDraw ? energy('Set the missing draw') : null]
    : short > 0 ? [`Your bay's machines draw ${short} kJ a night more than their PowerBlocs give`, 'warn', { label: 'See your Machine Bay', href: '#bay' }]
    : empty ? ['Nothing planned yet. Load your save to start.', 'info', null]
    : ['No warnings yet. Add your machines in Energy to check power.', 'info', energy('Add your machines')]
  return { title, tone, next, stickers }
}

const RANK: Record<Tone, number> = { danger: 0, warn: 1, info: 2, ok: 2 }
const ORDER = ['power', 'buy', 'bay', 'inv']
/** Most urgent card first, so on a phone an urgent card is never below the fold; empty cards last. Ties: power before shopping. */
export function byUrgency<T extends { key: string; tone: Tone; empty: boolean }>(cards: T[]): T[] {
  return [...cards].sort((x, y) => Number(x.empty) - Number(y.empty) || RANK[x.tone] - RANK[y.tone] || ORDER.indexOf(x.key) - ORDER.indexOf(y.key))
}
