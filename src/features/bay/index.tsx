import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { partNo } from '../../lib/partNo'
import {
  canPlace, CATALOG, defaultStore, dims, firstFree, fromCatalog, isExample, kjPerBloc, MAX_SIZE, newUid, normalizeStore, PRESETS,
  scoreBay, shapeCells, STORE_KEY, type Bay, type BayItem, type BayStore, type CatalogItem, type Goal, type PlaceProblem, type Rot,
} from './model'
import { better, EFFORT, groupCost, noticeableKj, SEARCHES, type AnnealResult, type Suggestion } from './solver'
import { MY_ITEMS, paletteGroups, shortLabel } from './palette'
import { results, type FullCell } from './results'
import { links } from './links'
import { colorOfPart } from '../../lib/partColor'
import { Icon } from '../../lib/Icon'
import { openSaveLoader } from '../../lib/save/open'
import { bayPower, powerSplit } from '../../lib/bayPower'
import { statTag, statTitle } from '../modules/helpers'
import { GROUP_WEIGHT, joinBays, splitSummary } from './acrossBays'
import { combineBays } from '../../lib/combineBays'
import { broughtSay, floorLeft, fromFloor, keepHelpful, placeFloor } from './floor'
import { applySwaps, asBattery, asConverter, chooseSwap, converterSwaps, type ConverterSwap } from './converters'
import './bay.css'

type Drag = { item: BayItem; fromGrid: boolean; ox: number; oy: number; sx: number; sy: number; px: number; py: number; moved: boolean; at?: { inside: boolean; x: number; y: number } }
// all: every bay, when the search ran across all of them (items is then the open bay's part of it)
type Proposal = { items: BayItem[]; kj: number; from: number; value: number; fromValue: number; moved?: number; text?: string; all?: Bay[]; across?: { name: string; to: string }[]; lead?: string; swaps?: string[]; brought?: { item: BayItem; to: string }[]; noRoom?: BayItem[]; floorLeft?: BayItem[] }

// Parts read from a save keep the save's own ids ("powerblock"), so the parts list counts them by catalog name.
const catalogIdOf = (it: Pick<BayItem, 'catalogId' | 'name'>) => CATALOG.find((c) => c.name === it.name)?.catalogId ?? it.catalogId
const turn = (it: BayItem): BayItem => ({ ...it, rot: ((it.rot + 1) % 4) as Rot })
const why = (p: PlaceProblem) => (p.reason === 'out' ? "That doesn't fit inside the bay." : `That spot overlaps ${p.with.name}.`)
// wave 1 had a "count spare cylinders" toggle; carry it into the first layout
const oldSpares = () => { try { return localStorage.getItem('bay:spares') === 'true' } catch { return false } }

function Shape({ item, className }: { item: BayItem; className: string }) {
  const d = dims(item)
  return (
    <span className={className} style={{ left: `calc(${item.x} * var(--bay-cell))`, top: `calc(${item.y} * var(--bay-cell))`, width: `calc(${d.w} * var(--bay-cell))`, height: `calc(${d.h} * var(--bay-cell))` }} aria-hidden="true">
      {shapeCells(item).map(([x, y]) => (
        <span key={`${x},${y}`} className="bay-cellpart" style={{ left: `calc(${x} * var(--bay-cell))`, top: `calc(${y} * var(--bay-cell))` }} />
      ))}
    </span>
  )
}

export default function BayEditor() {
  const [first] = useState(() => defaultStore(oldSpares()))
  const [raw, setRaw] = useLocalStorage<unknown>(STORE_KEY, first)
  const store = useMemo(() => normalizeStore(raw, () => defaultStore(oldSpares())), [raw])
  const [undo, setUndo] = useState<BayStore | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [hint, setHint] = useState('')
  const [drag, setDrag] = useState<Drag | null>(null)
  const [effort, setEffort] = useLocalStorage<keyof typeof EFFORT>('bay:effort', 'normal')
  const [goal, setGoal] = useLocalStorage<Goal>('bay:goal', 'machines')
  const [together, setTogether] = useLocalStorage('bay:together', true) // keep a category's machines in one bay
  const [useFloorParts, setUseFloorParts] = useLocalStorage('bay:floor', false) // bring PowerBlocs, cells and machines in from the shop floor
  const [convSwap, setConvSwap] = useLocalStorage('bay:converters', false) // feed Current Converter machines too, and say when a cell can replace the converter
  const [kept, setKept] = useLocalStorage('bay:exampleKept', false)
  const [query, setQuery] = useState('')
  const [hover, setHover] = useState<string | null>(null)
  const [pointed, setPointed] = useState<string | null>(null) // a part under the mouse on the bay: lights its contacts and its row
  const [progress, setProgress] = useState<{ it: number; total: number; kj: number } | null>(null)
  const [proposal, setProposal] = useState<Proposal | null>(null)
  const [peek, setPeek] = useState(false) // during a proposal: look at your own layout again before deciding
  const closeProposal = () => { setProposal(null); setPeek(false) }
  const [pv, setPv] = useState(0) // the bay shown while a proposal across bays is up (may be a bay you don't have yet)
  // a proposal across bays shows one of its bays; a bay it adds is empty under "Yours"
  const bay = proposal?.all ? (store.bays[pv] ?? { ...proposal.all[pv], items: [] }) : store.bays[store.active]
  const customFold = useRef<HTMLDetailsElement>(null)
  const [custom, setCustom] = useState({ name: '', w: 2, h: 2, chargeable: true })
  const gridRef = useRef<HTMLDivElement>(null)
  const workers = useRef<Worker[]>([])
  const justDragged = useRef(false)
  const focusNext = useRef<string | null>(null)

  const { kj } = useMemo(() => scoreBay(bay, goal), [bay, goal])
  const per = kjPerBloc(bay) // kJ a night per PowerBloc side
  const [ideas, setIdeas] = useState<{ for: Bay; list: Suggestion[] | null } | null>(null)
  const locked = !!progress || !!proposal
  const sel = bay.items.find((i) => i.uid === selected)

  useEffect(() => () => workers.current.forEach((w) => w.terminate()), [])
  // the grid sizes its own cells in CSS; read the result, so a tile knows whether its label fits
  const [cellPx, setCellPx] = useState(40)
  useEffect(() => {
    const el = gridRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setCellPx(el.clientWidth / bay.w))
    ro.observe(el)
    return () => ro.disconnect()
  }, [bay.w])
  // move keyboard focus to a just-placed item once it is rendered
  useEffect(() => {
    if (!focusNext.current) return
    gridRef.current?.querySelector<HTMLElement>(`[data-uid="${focusNext.current}"]`)?.focus()
    focusNext.current = null
  })

  const undoLink = useRef<HTMLButtonElement>(null)
  const saidBySave = useRef('') // the status a change wrote, so its line offers Undo (an error's line does not)
  const save = (next: Bay, msg = '') => {
    setUndo(store)
    setRaw({ ...store, bays: store.bays.map((b, i) => (i === store.active ? next : b)) })
    setHint(msg)
    saidBySave.current = msg
  }
  // "Removed X. Undo": the way back takes focus, since the thing that had it is gone
  useEffect(() => { if (document.activeElement === document.body || !document.activeElement) undoLink.current?.focus({ preventScroll: true }) }, [hint, undo])
  const focusItem = (uid: string) => {
    setSelected(uid)
    focusNext.current = uid
  }
  const tryPut = (it: BayItem, focus = true) => {
    const p = canPlace(bay, it)
    if (p) return setHint(why(p))
    const exists = bay.items.some((o) => o.uid === it.uid)
    save({ ...bay, items: exists ? bay.items.map((o) => (o.uid === it.uid ? it : o)) : [...bay.items, it] })
    if (focus) focusItem(it.uid)
  }
  const remove = (it: BayItem) => {
    save({ ...bay, items: bay.items.filter((o) => o.uid !== it.uid) }, `Removed ${it.name}.`)
    setSelected(null)
  }
  // tap/click an empty cell while an item is selected: move it there (top-left on that cell, nudged inside the bay)
  const moveSelectedTo = (px: number, py: number) => {
    if (justDragged.current || locked || !sel) return void setSelected(null)
    const at = locate(px, py, { ox: 0, oy: 0 })
    const d = dims(sel)
    tryPut({ ...sel, x: Math.max(0, Math.min(at.x, bay.w - d.w)), y: Math.max(0, Math.min(at.y, bay.h - d.h)) })
  }
  const addFromPalette = (c: CatalogItem) => {
    if (justDragged.current) return void (justDragged.current = false)
    const spot = firstFree(bay, fromCatalog(c))
    if (!spot) return setHint(`No room left for ${c.name}.`)
    tryPut(spot)
  }

  // ---- pointer drag (works with mouse, pen and touch; R or right-click turns the item mid-drag) ----
  const locate = (px: number, py: number, d: Pick<Drag, 'ox' | 'oy'>) => {
    const r = gridRef.current!.getBoundingClientRect()
    const cs = r.width / bay.w
    const inside = px >= r.left && px < r.right && py >= r.top && py < r.bottom
    return { inside, x: Math.floor((px - r.left) / cs) - d.ox, y: Math.floor((py - r.top) / cs) - d.oy }
  }
  const startDrag = (e: ReactPointerEvent, item: BayItem, fromGrid: boolean) => {
    if (locked || e.button !== 0) return
    const d = dims(item)
    const at = locate(e.clientX, e.clientY, { ox: 0, oy: 0 })
    const ox = fromGrid ? at.x - item.x : Math.floor((d.w - 1) / 2)
    const oy = fromGrid ? at.y - item.y : Math.floor((d.h - 1) / 2)
    if (fromGrid) (e.currentTarget as HTMLElement).focus() // not every browser focuses a button on click
    setDrag({ item, fromGrid, ox, oy, sx: e.clientX, sy: e.clientY, px: e.clientX, py: e.clientY, moved: false })
  }
  useEffect(() => {
    if (!drag) return
    const update = (d: Drag) => setDrag({ ...d, at: locate(d.px, d.py, d) })
    const rotate = () => {
      const item = turn(drag.item)
      const d = dims(item)
      update({ ...drag, item, ox: Math.min(drag.ox, d.w - 1), oy: Math.min(drag.oy, d.h - 1) })
    }
    const move = (e: PointerEvent) =>
      update({ ...drag, px: e.clientX, py: e.clientY, moved: drag.moved || Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 4 })
    const up = (e: PointerEvent) => {
      setDrag(null)
      if (!drag.moved) return
      justDragged.current = true
      const at = locate(e.clientX, e.clientY, drag)
      if (at.inside) tryPut({ ...drag.item, x: at.x, y: at.y })
      else if (drag.fromGrid) remove(drag.item)
      setTimeout(() => (justDragged.current = false))
    }
    const cancel = () => setDrag(null)
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrag(null)
      else if (drag.moved && (e.key === 'r' || e.key === 'R')) rotate()
    }
    const menu = (e: MouseEvent) => { e.preventDefault(); rotate() }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', key)
    window.addEventListener('contextmenu', menu)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', key)
      window.removeEventListener('contextmenu', menu)
    }
  })

  const ghost = drag?.moved && drag.at ? (() => {
    const at = drag.at!
    const item = { ...drag.item, x: at.x, y: at.y }
    return { item, inside: at.inside, problem: at.inside ? canPlace(bay, item) : null }
  })() : null
  const status = ghost
    ? ghost.inside ? (ghost.problem ? why(ghost.problem) : 'Let go to place it. R or right-click turns it.') : drag!.fromGrid ? 'Let go here to remove it.' : 'Drop it on the bay.'
    : hint

  // ---- keyboard on a placed item ----
  const onItemKey = (e: ReactKeyboardEvent, it: BayItem) => {
    if (drag) return // keys mid-drag belong to the dragged item
    const step: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    if (step[e.key]) {
      e.preventDefault()
      tryPut({ ...it, x: it.x + step[e.key][0], y: it.y + step[e.key][1] })
    } else if (e.key === 'r' || e.key === 'R') tryPut(turn(it))
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(it) }
    else if (e.key === 'Escape') { setSelected(null); (e.target as HTMLElement).blur() }
  }

  // ---- bay size ----
  const presetIdx = PRESETS.findIndex((p) => p.w === bay.w && p.h === bay.h)
  const [pickedCustom, setCustomSize] = useState(false)
  const customSize = pickedCustom || presetIdx < 0
  const resize = (w: number, h: number, name: string) => {
    if (!(w >= 1 && h >= 1 && w <= MAX_SIZE && h <= MAX_SIZE)) return setHint(`Pick a size from 1 to ${MAX_SIZE}.`)
    const next = { ...bay, w, h, name }
    const stuck = bay.items.filter((it) => canPlace(next, it))
    if (stuck.length) return setHint(`${stuck.length} item${stuck.length > 1 ? 's' : ''} would be outside a ${w} x ${h} bay. Move or remove ${stuck.length > 1 ? 'them' : 'it'} first (or empty the bay under Reset / example).`)
    save(next)
  }
  const sizeInput = (dim: 'w' | 'h') => (
    <label className="bay-dim-input">
      <span className="visually-hidden">{dim === 'w' ? 'Width' : 'Height'}</span>
      <input
        key={`${dim}${bay[dim]}`} type="number" min={1} max={MAX_SIZE} defaultValue={bay[dim]} disabled={locked}
        onBlur={(e) => {
          const v = Math.trunc(Number(e.target.value))
          if (v !== bay[dim]) resize(dim === 'w' ? v : bay.w, dim === 'h' ? v : bay.h, 'Custom bay')
          e.target.value = String(bay[dim])
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </label>
  )

  // ---- auto-arrange ----
  // with several bays the search runs across all of them, so a bay with no PowerBloc can still get one
  const pool = store.bays.flatMap((b) => b.items)
  const canArrange = pool.some((i) => i.kind === 'bloc') && pool.some((i) => i.kind === 'target')
  const best = useRef<Proposal | null>(null)
  const stop = () => {
    workers.current.forEach((w) => w.terminate())
    workers.current = []
    setProgress(null)
  }
  const spawn = () => {
    const w = new Worker(new URL('./bay.worker.ts', import.meta.url), { type: 'module' })
    workers.current.push(w)
    return w
  }
  // Stop keeps the best layout found so far.
  const finish = (msg: string) => {
    stop()
    const b = best.current
    if (b && (b.value > b.fromValue || b.lead || b.swaps || b.brought?.length)) { setPv(store.active); setProposal(b) }
    else setHint(msg)
  }
  // Several searches side by side, each with its own seed; the best (then the one with fewest moves) wins.
  // compare: half the searches on your bays, half with one more empty Expanded bay, then say whether it's worth buying.
  const arrange = (compare = false) => {
    stop()
    const iterations = effort === 'thorough' ? EFFORT.thorough : EFFORT.normal
    const total = iterations * SEARCHES
    const its = new Array<number>(SEARCHES).fill(0)
    const extra: Bay = { name: `Machine Bay (Expanded) ${store.bays.length + 1}`, w: 11, h: 14, items: [], ...(bay.psu ? { psu: true } : {}) }
    // "Swap converters for cells": each set of bays is searched twice, as it is and with converter machines fed
    // "Use parts from the shop floor": floor parts start in the first free spots of every set of bays
    const floor = useFloorParts ? store.floor ?? [] : []
    const swapping = convSwap && [...store.bays.flatMap((b) => b.items), ...floor].some((i) => i.converter)
    const per = swapping ? 2 : 1
    const runs = (compare ? [store.bays, [...store.bays, extra]] : [store.bays]).flatMap((have) => (swapping ? [false, true] : [false]).map((swap) => {
      const { bays: own, noRoom } = floor.length ? placeFloor(have, floor) : { bays: have, noRoom: [] }
      const bays = swap ? own.map((b) => ({ ...b, items: asBattery(b.items) })) : own
      const joined = bays.length > 1 ? joinBays(bays) : null
      const src = joined?.bay ?? bays[0]
      const groups = joined && together ? joined.groups(GROUP_WEIGHT) : undefined
      const sc = scoreBay(src, goal)
      const start = { kj: sc.kj, value: sc.value - (groups ? groupCost(src.items, groups) * GROUP_WEIGHT : 0) }
      return { bays, joined, src, groups, start, swap, noRoom, top: null as AnnealResult | null, best: null as Proposal | null, conv: [] as ConverterSwap[] }
    }))
    const mine = floor.length ? { kj: scoreBay(combineBays(store.bays)!).kj } : runs[0].start // your kJ now, floor parts not counted
    // floor parts that do nothing go back to the floor; consumed: floor cells fitted into a converter machine
    const withFloor = (p: Proposal | null, v: number, consumed: string[] = []): Proposal | null => {
      if (!p?.all || !floor.length) return p
      const { bays: all, brought } = keepHelpful(p.all)
      return { ...p, all, items: all[store.active].items, brought, noRoom: runs[v * per].noRoom, floorLeft: floorLeft(floor, all, consumed) }
    }
    // the layout to show for set v: with the swap only when it feeds every converter machine and costs the others nothing
    const chosen = (v: number): Proposal | null => {
      const off = runs[v * per], on = runs[v * per + 1]
      if (!on?.best || !off.best) return withFloor(off.best, v)
      const fedOf = (p: Proposal) => bayPower(p.all ? combineBays(p.all)! : { ...bay, items: p.items }).fed
      const c = chooseSwap(fedOf(off.best), fedOf(on.best), on.conv, on.best.all ?? on.bays)
      if (c.use === 'off') return withFloor({ ...off.best, swaps: c.say }, v)
      // with the swap, Apply stores each machine holding its cell and that loose cell gone; without it, the converters
      // stay in and PowerBlocs beside them charge nothing. Either way kJ is counted as the shop will have it.
      const all = on.best.all && c.swap ? applySwaps(on.best.all, on.conv) : on.best.all
      const items = all ? all[store.active].items : c.swap ? applySwaps([{ ...on.bays[0], items: on.best.items }], on.conv)[0].items : on.best.items
      const kj = scoreBay(all ? combineBays(all)! : { ...bay, items }).kj
      const consumed = c.swap ? on.conv.flatMap((s) => (s.cell && fromFloor(s.cell.item) ? [s.cell.item.uid] : [])) : []
      return withFloor({ ...on.best, items, ...(all && { all }), kj, swaps: c.say }, v, consumed)
    }
    let left = SEARCHES
    setProgress({ it: 0, total, kj: mine.kj })
    setHint('')
    best.current = null
    for (let k = 0; k < SEARCHES; k++) {
      const run = runs[k % runs.length]
      const w = spawn()
      w.onmessage = (e: MessageEvent<{ type: string; it: number } & AnnealResult>) => {
        const m = e.data
        its[k] = m.it
        if (m.type !== 'tick') {
          const top = (run.top = run.top ? better(run.top, m) : m)
          // with floor parts every proposal carries all its bays, so Apply can also say what left the floor
          const all = run.joined?.split(top.items).map((b) => ({ ...b, items: asConverter(b.items) })) ?? (floor.length ? [{ ...run.bays[0], items: asConverter(top.items) }] : undefined)
          const items = asConverter(all ? all[store.active].items : top.items)
          if (run.swap) run.conv = converterSwaps(all ?? [{ ...run.bays[0], items }])
          run.best = { items, kj: top.kj, from: mine.kj, value: top.value, fromValue: run.start.value, moved: top.moved - top.items.filter((i) => fromFloor(i) && ((s) => !!s && (s.x !== i.x || s.y !== i.y || s.rot !== i.rot))(run.src.items.find((o) => o.uid === i.uid))).length, ...(all ? { all, ...(run.joined && { across: run.joined.changed(top.items.filter((i) => !fromFloor(i))) }) } : {}) }
          if (!compare) best.current = chosen(0)
        }
        if (m.type === 'done' && --left === 0) {
          const say = compare ? pickBayCount(chosen(0), chosen(1), store.bays.length + 1) : ''
          if (say) return finish(say)
          return finish(`Your layout is already the best one found (${mine.kj} kJ a night${runs[0].joined ? ' across your bays' : ''}). Run it again to try another search.`)
        }
        setProgress({ it: its.reduce((a, b) => a + b, 0), total, kj: Math.max(...runs.map((r) => r.top?.kj ?? 0), mine.kj) })
      }
      w.onerror = () => { stop(); setHint('Auto-arrange failed to run in this browser.') }
      w.postMessage({ bay: run.src, seed: Math.floor(Math.random() * 2 ** 31), iterations, goal, groups: run.groups })
    }
  }
  // Another bay is worth buying when machines get a noticeable amount more, or every kind finally fits in its own bay.
  // Sets best.current; returns words for when there is nothing to show.
  const pickBayCount = (now: Proposal | null, more: Proposal | null, n: number): string => {
    best.current = now
    if (!now || !more?.all) return ''
    const fed = (p: Proposal) => bayPower(p.all ? combineBays(p.all)! : { ...bay, items: p.items }).fed
    const split = (p: Proposal) => (p.all ? splitSummary(p.all).split.length : 0)
    const gain = fed(more) - fed(now)
    const worth = gain >= noticeableKj(bay) || (together && split(more) < split(now) && gain >= 0)
    const need = bayPower(combineBays(store.bays)!).need
    const them = `${store.bays.length} bay${store.bays.length > 1 ? 's' : ''}`
    if (worth) { best.current = { ...more, lead: `Worth another bay: with ${n} bays machines get ${fed(more)} of ${need} kJ, against ${fed(now)} with your ${them}${split(more) < split(now) ? ', and no kind is split across bays' : ''}. Buy a Machine Bay (Expanded) first, then apply this.` }; return '' }
    const no = `Another bay isn't worth it: machines would get ${Math.max(0, gain)} kJ more (${fed(more)} of ${need}).`
    if (now.value <= now.fromValue) { best.current = null; return `${no} Your ${them} ${store.bays.length > 1 ? 'are' : 'is'} already arranged as well as the search found.` }
    best.current = { ...now, lead: `${no} Here's the best for your ${them}.` }
    return ''
  }
  // what-ifs: add a bloc or a cell, or take out an item that takes no charge
  const findIdeas = () => {
    stop()
    const w = spawn()
    const forBay = bay
    setIdeas({ for: forBay, list: null })
    w.onmessage = (e: MessageEvent<{ list: Suggestion[] }>) => { stop(); setIdeas({ for: forBay, list: e.data.list }) }
    w.onerror = () => { stop(); setIdeas(null); setHint('Suggestions failed to run in this browser.') }
    w.postMessage({ mode: 'suggest', bay, seed: Math.floor(Math.random() * 2 ** 31), iterations: EFFORT.normal / 3, goal })
  }
  const showIdea = (s: Suggestion) => {
    const gains = [s.gainKj > 0 && `${s.gainKj} kJ more`, s.gainFed > 0 && `${s.gainFed} kJ more to machines`].filter(Boolean).join(' and ')
    setHint('')
    setProposal({ items: s.items, kj: s.kj, from: kj, value: 0, fromValue: 0, text: `${s.text}: ${s.kj} kJ a night, ${gains} than the best arrangement of what you have now.` })
  }
  const proposalSay = !proposal ? '' : proposal.text ?? (() => {
    const now = proposal.all ? combineBays(store.bays)! : bay
    const d = proposal.kj - proposal.from, g = bayPower({ ...now, items: (proposal.all ? combineBays(proposal.all)! : proposal).items }).fed - bayPower(now).fed
    const mv = proposal.moved ? ` Moves ${proposal.moved} part${proposal.moved > 1 ? 's' : ''}.` : ''
    // parts that change bay have to be carried across in the game, so name them
    const tally = new Map<string, number>()
    for (const c of proposal.across ?? []) tally.set(`${c.name} to ${c.to}`, (tally.get(`${c.name} to ${c.to}`) ?? 0) + 1)
    const floorSay = proposal.brought?.length ? ` Bring in from the shop floor: ${broughtSay(proposal.brought)}.` : ''
    const across = tally.size ? ` Into another bay: ${[...tally].map(([t, n]) => (n > 1 ? `${n} x ${t}` : t)).join(', ')}.` : ''
    const sum = proposal.all && together ? splitSummary(proposal.all) : null
    const groupsSay = sum ? ` ${sum.bays.join('. ')}.${sum.split.length ? ` Still split, because keeping ${sum.split.join(' and ')} together cost too much power.` : ''}` : ''
    return `${proposal.lead ? `${proposal.lead} ` : ''}A layout with ${proposal.kj} kJ a night${proposal.all ? ' across your bays' : ''}${d > 0 ? `, ${d} more than yours` : d < 0 ? `, ${-d} less than yours` : ''}${g > 0 ? `, and machines get ${g} kJ more of the power they draw` : ''}.${mv}${floorSay}${across}${groupsSay}`
  })()

  const viewing = !!proposal && !peek
  // a bay's number only when two share a name
  const bayLabel = (i: number) => { const b = store.bays[i]; return store.bays.filter((o) => o.name === b.name).length > 1 ? `${b.name} (${i + 1})` : b.name }
  const bayOptions = store.bays.map((_, i) => <option key={i} value={i}>{bayLabel(i)}</option>)
  const shown = viewing ? (proposal.all?.[pv]?.items ?? proposal.items) : bay.items
  // the other bays as they are (or as the proposal leaves them), so a full cell can go to a machine there
  const otherBays = useMemo(() => {
    const at = proposal?.all ? pv : store.active
    const named = (viewing ? proposal.all ?? [] : store.bays).map((b, i) => ({ ...b, name: store.bays[i] ? bayLabel(i) : b.name }))
    return named.filter((_, i) => i !== at)
  }, [viewing, proposal, pv, store])
  const res = useMemo(() => results({ items: shown, psu: bay.psu }, otherBays), [shown, bay.psu, otherBays])
  const shownCharged = new Map(res.charged.map((r) => [r.item.uid, r.blocs]))
  const shownLinks = useMemo(() => links(shown), [shown])
  const lit = hover ?? pointed ?? (locked ? null : selected) // the part whose PowerBloc contacts light up
  const freeCells = bay.w * bay.h - shown.reduce((n, it) => n + shapeCells(it).length, 0)
  // what a selected part is doing: how many PowerBlocs feed it, or how many parts it feeds
  // where a full loose cell should go (results.ts picks the machine)
  const fullSays = (f: FullCell) => !f.into
    ? 'Sell it, or keep it for a machine that runs low'
    : `Swap into ${f.into.name}${partNo(otherBays.find((b) => b.items.includes(f.into!))?.items ?? shown, f.into)}${f.bay ? ` in ${f.bay}` : ''}${f.nights !== null ? `, out in ${f.nights} night${f.nights === 1 ? '' : 's'}` : ` (${f.into.charge!.now} of ${f.into.charge!.max} kJ)`}`
  const selSays = (it: BayItem) => {
    const n = shownLinks.filter((l) => l.bloc === it.uid || l.target === it.uid).length
    if (it.kind === 'bloc') return n ? `feeds ${n} part${n > 1 ? 's' : ''}, +${n * per} kJ` : 'feeds nothing here'
    if (it.kind === 'other') return 'never charged'
    const full = res.full.find((f) => f.item === it)
    if (full) return `full. ${fullSays(full)}`
    return n ? `+${n * per} kJ from ${n} PowerBloc${n > 1 ? 's' : ''}` : 'not charged'
  }
  const { pinned, groups } = paletteGroups(CATALOG, query, store.bays.some((b) => b.items.some((i) => i.catalogId.startsWith('my-'))))
  const chip = (c: CatalogItem) => {
    const shape = fromCatalog(c)
    const px = Math.max(3, Math.min(8, Math.floor(28 / Math.max(c.w, c.h)))) // preview fits a 28px box
    const n = bay.items.filter((i) => catalogIdOf(i) === c.catalogId).length
    return (
      <li key={c.catalogId}>
        <button type="button" className="bay-chip" disabled={locked} onClick={() => addFromPalette(c)} onPointerDown={(e) => startDrag(e, shape, false)} title={`${c.name}, ${c.w} x ${c.h}${n ? `, ${n} in the bay` : ''}. Tap to add, or drag onto the bay.`}>
          <span className="bay-chip-box" aria-hidden="true">
            <span className="bay-chip-shape" style={{ width: c.w * px, height: c.h * px, '--part': colorOfPart(c) } as CSSProperties}>
              {shapeCells(shape).map(([x, y]) => <i key={`${x},${y}`} style={{ left: x * px, top: y * px, width: px - 1, height: px - 1 }} />)}
            </span>
          </span>
          <span className="bay-chip-name">{c.name}</span>
          <span className="bay-chip-have">{n > 0 && <>have {n}<span className="visually-hidden"> in the bay</span></>}</span>
          <span className="bay-dim">{c.w} x {c.h}</span>
        </button>
      </li>
    )
  }
  const pick = (uid: string) => { if (!locked) focusItem(uid) }
  // a battery that fills to kJ / need, so "+6 of 6" reads full and "+6 of 12" half; a part with no draw (a cell) is full
  const battery = (kj: number, need?: number) => {
    const fill = need ? Math.min(1, kj / need) : 1
    return <span className={`bay-batt${fill < 1 ? ' is-short' : ''}${need ? '' : ' is-cell'}`} style={{ '--fill': fill } as CSSProperties} aria-hidden="true"><i /></span>
  }
  // A tile too small for a label and its +N badge (under 40 x 28px) shows the badge only; one with no badge keeps its
  // label down to 24 x 20px. The name stays in its title and aria-label either way.
  const labelFits = (it: BayItem) => {
    const d = dims(it), w = d.w * cellPx, h = d.h * cellPx
    return (shownCharged.get(it.uid) ?? 0) > 0 ? w >= 40 && h >= 28 : w >= 24 && h >= 20
  }
  // the label a tile shows: its full name when it fits, else initials ("PB"); a charged thin tile leaves room for its badge
  const tileLabel = (it: BayItem) => {
    const d = dims(it)
    return shortLabel(it.name, (shownCharged.get(it.uid) ?? 0) > 0 && (d.w < 2 || d.h < 2) ? Math.max(1, d.w - 1) : d.w)
  }

  // number repeated names in reading order, so "Energy Cell 2" in the list matches one tile
  const dupNo = (it: BayItem) => partNo(shown, it)
  // a long name wraps to a second line; its number stays on the last word
  const nameCell = (it: BayItem) => (
    <span className="row-main bay-res-name">{it.name}{dupNo(it) && <span className="bay-res-no">{dupNo(it)}</span>}{it.stats && statTag(it.stats) && <span className="bay-tag" title={statTitle(it.stats)}> {statTag(it.stats)}</span>}</span>
  )

  const example = isExample(bay) && !kept

  const viewKj = progress ? progress.kj : res.kj
  // the power story (DESIGN.md "Power words"): the total is text colour; the machines figure carries the state
  const power = useMemo(() => bayPower({ items: shown, psu: bay.psu }), [shown, bay.psu])
  const { short } = power
  const tone = !power.need ? '' : short > 0 ? 'tone-warn' : 'tone-ok'
  const split = !power.kj ? '' : power.need ? powerSplit(power) : `${power.kj} kJ a night, all to cells and other parts`
  // initials on the board, spelled out in the key ("PB PowerBloc"); only those a tile actually shows
  const initials = (list: BayItem[]) => [...new Map(list.map((it) => [tileLabel(it), it.name] as const).filter(([s, n]) => s !== n).map(([s, n]) => [`${s} ${n}`, [s, n] as const])).values()]
  const abbrevs = initials(shown.filter(labelFits))
  // the room the key takes, from every tile's initials (not just the shown ones), so the board's size never feeds back into it
  const allAbbrevs = initials(shown).length
  const keyLines = allAbbrevs ? (allAbbrevs > 3 ? 3 : 2) : 1 // States, then the initials on the board
  // machines (they draw power) worst fed first, then cells and parts with no known draw
  const machines = res.charged.filter((r) => r.item.need).sort((a, b) => b.item.need! - b.kj - (a.item.need! - a.kj) || a.item.name.localeCompare(b.item.name))
  const others = res.charged.filter((r) => !r.item.need)
  const chargeable = res.charged.length + res.uncharged.length
  const applyProposal = () => {
    if (!proposal) return
    if (proposal.all) {
      setUndo(store)
      setRaw({ ...store, bays: proposal.all, active: pv, ...(proposal.floorLeft && { floor: proposal.floorLeft }) }) // every bay in one write, so one Undo takes it all back
      const msg = `Applied across your bays: ${proposal.kj} kJ a night.`
      setHint(msg)
      saidBySave.current = msg
    } else save({ ...bay, items: proposal.items }, `Applied: ${proposal.kj} kJ a night.`)
    closeProposal()
  }
  // One lit button, three jobs in turn: Auto-arrange, Stop while it searches, Apply on a proposal.
  const primary = progress
    ? { label: 'Stop', run: () => finish('Stopped before finding anything better.'), off: false }
    : proposal
      ? { label: 'Apply', run: applyProposal, off: false }
      : { label: 'Auto-arrange', run: () => arrange(), off: !canArrange }
  const primaryButton = (
    // while the example banner asks for a save, "Load my save" is the lit button and Auto-arrange steps back
    <button type="button" className={`primary${example && !locked ? ' unlit' : ''}`} onClick={primary.run} disabled={primary.off} title={primary.off ? 'Add a PowerBloc and something to charge first' : undefined}>
      {primary.label}
    </button>
  )
  const undoLast = () => { if (undo) { setRaw(undo); setUndo(null); setHint('Undone.'); setSelected(null) } }
  const trayGroups = [
    ...(pinned.length ? [{ name: 'Basics', items: pinned }] : []),
    ...groups.filter((g) => g.name !== MY_ITEMS),
    ...groups.filter((g) => g.name === MY_ITEMS),
  ]

  return (
    <div className={`bay${example ? ' has-example' : ''}${viewKj ? '' : ' is-zero'}`} style={{ '--bay-key-lines': keyLines } as CSSProperties}>
      <h2 className="visually-hidden">Machine Bay</h2>

      <div className="bay-desk">
        {/* above the board at every width, so the choice is the first thing a new player meets */}
        {example && (
          <div className="callout tone-info bay-example" role="group" aria-label="Example bay">
            <p><span className="sticker tone-info">Example</span> This bay is an example, not yours.<span className="when-wide"> Load your save to bring yours in.</span></p>
            <span className="bay-example-btns">
              <button type="button" className="primary" onClick={openSaveLoader}>Load my save</button>
              <button type="button" disabled={locked} onClick={() => save({ ...bay, items: [] }, 'Emptied. Undo brings the example back.')}>Start empty</button>
              <button type="button" onClick={() => setKept(true)}>Keep it</button>
            </span>
          </div>
        )}

        <section className="win bay-parts" aria-labelledby="bay-parts-title">
          <div className="win-title"><span id="bay-parts-title">Parts</span></div>
          <div className="bay-parts-head">
            <label className="find is-block">
              <Icon name="search" size={16} />
              <input type="search" aria-label="Find a part" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a part" />
              <button type="button" className="icon quiet" aria-label="Clear the find field" onClick={(e) => { setQuery(''); (e.currentTarget.previousElementSibling as HTMLInputElement | null)?.focus() }}>
                <Icon name="close" size={16} />
              </button>
            </label>
            <p className="fine">
              <span className="bay-keys-touch">Tap a part to add it.</span>
              <span className="bay-keys-fine">Click a part to add it, or drag it onto the bay.</span>
            </p>
          </div>
          <div className="bay-tray scroll-row scroll-pane no-strike" role="group" aria-label="Parts: tap to add, or drag onto the bay">
            {trayGroups.map((g) => (
              <div key={g.name} className="bay-tray-group">
                <h3 className="label bay-tray-label">{g.name}</h3>
                <ul aria-label={g.name}>{g.items.map(chip)}</ul>
              </div>
            ))}
            {!trayGroups.length && (
              <p className="fine bay-tray-none">
                No part is called &quot;{query.trim()}&quot;.{' '}
                <button
                  type="button" className="link"
                  onClick={() => {
                    setCustom({ ...custom, name: query.trim() })
                    setQuery('')
                    if (customFold.current) customFold.current.open = true
                    customFold.current?.querySelector('input')?.focus()
                  }}
                >Make it a custom item</button>
              </p>
            )}
          </div>
          <details className="fold bay-custom" ref={customFold}>
            <summary>Custom item</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const w = Math.trunc(custom.w), h = Math.trunc(custom.h)
                if (!(w >= 1 && h >= 1 && w <= MAX_SIZE && h <= MAX_SIZE)) return setHint(`Pick a size from 1 to ${MAX_SIZE}.`)
                const it: BayItem = { uid: newUid(), catalogId: 'custom', name: custom.name.trim() || 'Custom item', w, h, x: 0, y: 0, rot: 0, kind: custom.chargeable ? 'target' : 'other' }
                const spot = firstFree(bay, it)
                if (!spot) return setHint(`No room left for a ${w} x ${h} item.`)
                tryPut(spot)
              }}
            >
              <fieldset disabled={locked}>
                <legend className="visually-hidden">Something not in the list</legend>
                <label className="field bay-custom-name"><span>Name</span> <input value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} placeholder="Custom item" /></label>
                <label className="field"><span>Width</span> <input type="number" min={1} max={MAX_SIZE} value={custom.w} onChange={(e) => setCustom({ ...custom, w: Number(e.target.value) })} /></label>
                <label className="field"><span>Height</span> <input type="number" min={1} max={MAX_SIZE} value={custom.h} onChange={(e) => setCustom({ ...custom, h: Number(e.target.value) })} /></label>
                <label className="bay-check"><input type="checkbox" checked={custom.chargeable} onChange={(e) => setCustom({ ...custom, chargeable: e.target.checked })} /> Chargeable</label>
                {/* a submit, so Enter adds it; styled as a plain button: the tool's one lit button is Auto-arrange */}
                <button type="submit" className="unlit">Add to bay</button>
              </fieldset>
            </form>
          </details>
        </section>

        <section className="win bay-window" aria-label={bay.name}>
          <div className="win-title">
            <span className="bay-title">{bay.name}</span>
            {/* the bay's total, in text colour: the state rides on the machines figure in the results */}
            <span className="win-meta" aria-live="polite"><b key={viewKj} className="bay-tick">{viewKj}</b> kJ<span className="bay-per"> {progress ? 'best so far' : viewing ? 'proposed' : 'a night'}</span></span>
          </div>

          <div className={`toolbar bay-bar${progress ? ' is-busy' : proposal ? ' is-proposal' : ''}`}>
            {progress ? (
              <p className="bay-bar-say">
                <progress value={progress.it} max={progress.total} aria-label="Search progress" /> <span>Searching for a better layout</span>
              </p>
            ) : proposal ? (
              <>
                <div className="seg" role="group" aria-label="Show on the bay">
                  <button type="button" aria-pressed={!peek} onClick={() => setPeek(false)}>Proposed</button>
                  <button type="button" aria-pressed={peek} onClick={() => setPeek(true)}>Yours</button>
                </div>
                {proposal.all && (
                  <label>
                    Show{' '}
                    <select value={pv} onChange={(e) => setPv(Number(e.target.value))}>{proposal.all.map((b, i) => <option key={i} value={i}>{b.name}{i >= store.bays.length ? ' (new)' : ''}</option>)}</select>
                  </label>
                )}
              </>
            ) : (
              <>
                <label className="bay-size" title="Bay size">
                  <span className="visually-hidden">Bay size</span>
                  <span className="bay-size-face" aria-hidden="true"><span className="fine when-wide">Size</span> {bay.w} x {bay.h} <Icon name="chevron" size={16} /></span>
                  <select
                    value={customSize ? 'custom' : presetIdx}
                    onChange={(e) => {
                      if (e.target.value === 'custom') return setCustomSize(true)
                      const p = PRESETS[Number(e.target.value)]
                      setCustomSize(false)
                      resize(p.w, p.h, p.name)
                    }}
                  >
                    {PRESETS.map((p, i) => <option key={p.name} value={i}>{p.name} {p.w} x {p.h}</option>)}
                    <option value="custom">Custom size</option>
                  </select>
                </label>
                {customSize && <span className="bay-dims">{sizeInput('w')}<span aria-hidden="true">x</span>{sizeInput('h')}</span>}
                {store.bays.length > 1 && (
                  <label>
                    Show{' '}
                    <select value={store.active} onChange={(e) => { setRaw({ ...store, active: Number(e.target.value) }); setSelected(null) }}>
                      {bayOptions}
                    </select>
                  </label>
                )}
                <button type="button" className="icon quiet" onClick={undoLast} disabled={!undo} aria-label="Undo" title="Undo the last change">
                  <svg className="icon" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M7.5 4.5 4 8l3.5 3.5M4 8h7.5a4 4 0 0 1 0 8H8" /></svg>
                </button>
              </>
            )}
            <span className="toolbar-end bay-bar-end">
              {proposal ? (
                <button type="button" onClick={closeProposal}>Keep mine</button>
              ) : progress ? null : (
                <>
                {store.bays.length > 1 && (
                  <label className="bay-longer bay-check" title="Keep machines of the same kind (chemistry, plants, water...) in one bay, even if that costs a few kJ">
                    <input type="checkbox" checked={together} onChange={(e) => setTogether(e.target.checked)} />
                    <span>Keep kinds together</span>
                  </label>
                )}
                {/* always shown, so a bay loaded before this option existed says why it has nothing to use */}
                <label className="bay-longer bay-check" title={store.floor?.length ? `${store.floor.length} PowerBlocs, cells and machines lying on the shop floor at your last save join auto-arrange; the result says which to carry in` : 'No shop floor parts known yet: Load my save, then Load every bay, to read your shop floor'}>
                  <input type="checkbox" checked={useFloorParts && !!store.floor?.length} disabled={!store.floor?.length} onChange={(e) => setUseFloorParts(e.target.checked)} />
                  <span>Use parts from the shop floor{store.floor?.length ? ` (${store.floor.length})` : ' (load your save)'}</span>
                </label>
                {[...pool, ...(useFloorParts ? store.floor ?? [] : [])].some((i) => i.converter) && (
                  <label className="bay-longer bay-check" title="Machines on a Current Converter get PowerBlocs too, and the result says when a cell can replace the converter">
                    <input type="checkbox" checked={convSwap} onChange={(e) => setConvSwap(e.target.checked)} />
                    <span>Swap converters for cells</span>
                  </label>
                )}
                <label className="bay-longer bay-check" title="Try harder: searches about three times as long, for a better chance at the best layout">
                  <input type="checkbox" aria-label="Try harder (slower)" checked={effort === 'thorough'} onChange={(e) => setEffort(e.target.checked ? 'thorough' : 'normal')} />
                  <span aria-hidden="true"><span className="when-wide">Try harder (slower)</span><span className="when-narrow">Try harder</span></span>
                </label>
                </>
              )}
              {primaryButton}
            </span>
          </div>

          <div className="bay-board">
            <div
              ref={gridRef}
              className={`bay-grid${locked ? ' bay-locked' : ''}`}
              style={{ '--bw': bay.w, '--bh': bay.h, width: `calc(${bay.w} * var(--bay-cell))`, height: `calc(${bay.h} * var(--bay-cell))` } as CSSProperties}
              aria-label={`${bay.name}, ${bay.w} wide by ${bay.h} tall`}
              role="group"
              onClick={(e) => e.target === e.currentTarget && moveSelectedTo(e.clientX, e.clientY)}
            >
              {shown.map((it) => {
                const n = shownCharged.get(it.uid) ?? 0
                const d = dims(it)
                const label = `${it.name} at column ${it.x + 1}, row ${it.y + 1}` + (it.kind === 'bloc' ? ', PowerBloc' : n ? `, charged by ${n} PowerBloc${n > 1 ? 's' : ''} (+${n * per} kJ)` : it.kind === 'target' ? ', not charged' : '') + (it.locked ? ', locked' : '')
                return (
                  <button
                    key={it.uid} type="button" data-uid={it.uid} aria-label={label} title={label} disabled={locked} tabIndex={locked ? -1 : 0}
                    className={`bay-item bay-k-${it.kind}${n ? ' bay-charged' : ''}${hover === it.uid ? ' bay-hint' : ''}${d.w < 2 || d.h < 2 ? ' bay-small' : ''}${it.cells ? ' bay-masked' : ''}${it.locked ? ' bay-pinned' : ''}${drag?.item.uid === it.uid ? ' bay-dragging' : ''}${drag?.moved && drag.item.uid === it.uid ? ' bay-lifted' : ''}${selected === it.uid && !locked ? ' bay-selected' : ''}`}
                    style={{ '--part': colorOfPart(it), left: `calc(${it.x} * var(--bay-cell))`, top: `calc(${it.y} * var(--bay-cell))`, width: `calc(${d.w} * var(--bay-cell))`, height: `calc(${d.h} * var(--bay-cell))` } as CSSProperties}
                    onFocus={() => { if (selected !== it.uid) setHint(''); setSelected(it.uid) }}
                    onPointerDown={(e) => startDrag(e, it, true)}
                    onPointerEnter={(e) => e.pointerType === 'mouse' && !drag && setPointed(it.uid)}
                    onPointerLeave={() => setPointed(null)}
                    onKeyDown={(e) => onItemKey(e, it)}
                    onContextMenu={(e) => { e.preventDefault(); if (!drag && !locked) tryPut(turn(it)) }}
                  >
                    {it.cells && <Shape item={{ ...it, x: 0, y: 0 }} className="bay-mask" />}
                    {labelFits(it) && <span className="bay-label">{tileLabel(it)}{it.kind === 'target' && d.w >= 2 && d.h >= 2 && tileLabel(it) === it.name && dupNo(it)}</span>}
                    {n > 0 && <b className="bay-gain">+{n * per}</b>}
                  </button>
                )
              })}
              {shownLinks.map((l) => (
                <i key={l.bloc + l.target} className={`bay-pip${lit === l.bloc || lit === l.target ? ' on' : ''}`} style={{ left: `calc(${l.x} * var(--bay-cell))`, top: `calc(${l.y} * var(--bay-cell))` }} aria-hidden="true" />
              ))}
              {!shown.length && !ghost && (
                <p className="bay-empty"><strong>The bay is empty.</strong> <span>Tap a part to add it, or drag it here. Auto-arrange needs a PowerBloc and something to charge.</span></p>
              )}
              {ghost?.inside && <Shape item={ghost.item} className={`bay-ghost ${ghost.problem ? 'bay-bad' : 'bay-ok'}`} />}
            </div>
          </div>

          {/* Two lines under the board. Line 1: what is in focus (counts and keys, the selected part and its actions,
              the search, or the proposal). Line 2: what just happened, else the key. */}
          <div className="bay-strip">
            {sel && !locked ? (
              <div className="bay-focus is-sel" role="group" aria-label={`Selected: ${sel.name}`}>
                <span className="swatch" style={{ '--swatch': colorOfPart(sel) } as CSSProperties} aria-hidden="true" />
                {/* two lines: name and size; what it does here and whether it holds a cell. The keys are in the idle line and the titles. */}
                <div className="bay-focus-say">
                  <p className="bay-sel-a"><strong>{sel.name}</strong>{sel.stats && statTag(sel.stats) && <span className="bay-tag" title={statTitle(sel.stats)}> {statTag(sel.stats)}</span>} <span className="fine">{sel.w} x {sel.h}</span></p>
                  <p className="bay-sel-b">
                    <span className="fine">{selSays(sel)}<span className="bay-keys-touch">. Tap an empty spot to move it.</span></span>
                    {sel.kind !== 'bloc' && catalogIdOf(sel) !== 'energy-cell' && (
                      <label className="bay-check" title="Has an energy cell installed, so PowerBlocs charge it">
                        <input type="checkbox" checked={sel.kind === 'target'} onChange={(e) => save({ ...bay, items: bay.items.map((o) => (o.uid !== sel.uid ? o : e.target.checked ? { ...o, kind: 'target', converter: undefined } : { ...o, kind: 'other' })) })} />
                        Has a cell
                      </label>
                    )}
                    <label className="bay-check" title="Auto-arrange leaves it where it is">
                      <input type="checkbox" checked={!!sel.locked} onChange={(e) => save({ ...bay, items: bay.items.map((o) => (o.uid === sel.uid ? { ...o, locked: e.target.checked || undefined } : o)) })} />
                      Pin
                    </label>
                  </p>
                </div>
                <span className="bay-strip-actions">
                  <button type="button" onClick={() => tryPut(turn(sel))} aria-keyshortcuts="R" title="Turn (R)">Turn</button>
                  <button type="button" onClick={() => remove(sel)} aria-keyshortcuts="Delete" title="Remove (Del)">Remove</button>
                </span>
              </div>
            ) : proposal ? (
              <div className="bay-focus is-proposal" role="status">
                <span className="sticker tone-ok">{proposal.text ? 'Idea' : 'Found'}</span>
                {/* the whole sentence rides in the title, since a narrow strip clips it at two lines */}
                <p className="bay-focus-say" title={proposalSay}>
                  {proposal.text ?? <>{proposal.lead && `${proposal.lead} `}A layout with <strong>{proposal.kj} kJ</strong>{proposalSay.slice(`${proposal.lead ? `${proposal.lead} ` : ''}A layout with ${proposal.kj} kJ`.length)}</>}
                </p>
              </div>
            ) : progress ? (
              <div className="bay-focus is-busy">
                <p className="bay-focus-say"><strong>Parts stay put</strong> until the search is done. <span className="fine">Stop keeps the best layout found so far.</span></p>
              </div>
            ) : (
              <div className="bay-focus">
                <p className="bay-focus-say bay-facts"><strong>{shown.length} part{shown.length === 1 ? '' : 's'}</strong><span className="bay-facts-sep" aria-hidden="true"> · </span> <span className="fine">{freeCells} of {bay.w * bay.h} cells free</span></p>
                <p className="fine bay-keys">
                  {!shown.length ? null : canArrange ? <>
                    <span className="bay-keys-touch">Tap a part on the bay to move, turn or remove it.</span>
                    <span className="bay-keys-fine">
                      Select a part, then <span><span className="kbd">Arrows</span> move</span> <span><span className="kbd">R</span> turn</span> <span><span className="kbd">Del</span> remove</span>
                    </span>
                  </> : 'Auto-arrange needs a PowerBloc and something to charge.'}
                </p>
              </div>
            )}
            <div className="bay-strip-foot">
              <p className="undo-line bay-status" role="status" title={status || undefined}>
                {status}
                {!ghost && hint && hint === saidBySave.current && undo && !locked && <> <button ref={undoLink} type="button" className="link" onClick={undoLast}>Undo</button></>}
              </p>
              {/* the key in two labelled lines: what the marks mean, then the initials on this board */}
              <div className="bay-key" role="group" aria-label="Key">
                <h3 className="bay-key-h">States</h3>
                <ul aria-label="States">
                  <li><span className="bay-key-charged" aria-hidden="true" /> Charged</li>
                  <li><b className="bay-gain">+{per}</b> kJ it gets</li>
                  <li title={`A PowerBloc side touching a part: ${per} kJ a night each`}><i className="bay-pip" aria-hidden="true" /> Contact</li>
                  <li><span className="bay-key-never" aria-hidden="true" /> Never charged</li>
                </ul>
                {abbrevs.length > 0 && <>
                  <h3 className="bay-key-h">On this board</h3>
                  <ul aria-label="On this board">
                    {abbrevs.map(([s, n]) => <li key={s + n} className="bay-key-abbr"><b>{s}</b> {n}</li>)}
                  </ul>
                </>}
              </div>
            </div>
          </div>
        </section>

        <section className="win bay-results" aria-labelledby="bay-res-title">
          <div className="win-title"><span id="bay-res-title">{viewing ? 'Proposed layout' : 'Where your kJ comes from'}</span></div>
          <div className="bay-res-body">
            {/* the headline is what reaches the machines; the bay's total stays in its title bar, once */}
            {(power.need > 0 || res.charged.length > 0) && (
              <div className={`bay-res-head ${tone}`}>
                {/* the one hero: what reaches the machines (or, with no known draws, how many parts are charged) */}
                <p className="bay-res-total">
                  <span className="bay-res-fig">
                    <b className="big-num">{power.need > 0 ? power.fed : res.charged.length}</b>
                    <span className="bay-res-of">of {power.need > 0 ? <>{power.need} kJ <span className="bay-res-to">to machines</span></> : <>{chargeable} parts <span className="bay-res-to">charged</span></>}</span>
                  </span>
                  {viewing && proposal.kj !== proposal.from
                    ? <span className="sticker tone-ok">{proposal.kj > proposal.from ? '+' : '-'}{Math.abs(proposal.kj - proposal.from)} <span className="unit">kJ</span> vs yours</span>
                    : power.need > 0 && <span className={`sticker ${tone}`}>{short > 0 ? <>Short {short} <span className="unit">kJ</span></> : 'All fed'}</span>}
                </p>
                {power.need > 0 ? (
                  <div className={`meter ${tone}`} style={{ '--value': `${Math.round((power.fed / power.need) * 100)}%` } as CSSProperties} aria-hidden="true"><span /></div>
                ) : (
                  <div className="bay-res-bar" aria-hidden="true">
                    {res.charged.map((r) => <span key={r.item.uid} style={{ flexGrow: r.kj, '--part': colorOfPart(r.item) } as CSSProperties} className={selected === r.item.uid || hover === r.item.uid || pointed === r.item.uid ? 'on' : ''} />)}
                  </div>
                )}
                {split && <p className="fine bay-res-split">{split}</p>}
              </div>
            )}

            {res.charged.length > 0 ? (
              [{ name: 'Machines', rows: machines }, { name: machines.length ? 'Cells and other parts' : '', rows: others }].filter((g) => g.rows.length).map((g) => (
                <div key={g.name} className="bay-res-group">
                  {g.name && <h3 className="label bay-res-label">{g.name}</h3>}
                  <ul className="rows bay-res-list">
                    {g.rows.map((r) => (
                      <li key={r.item.uid}>
                        <button type="button" className={`row${selected === r.item.uid && !locked ? ' on' : pointed === r.item.uid ? ' is-pointed' : ''}`} onClick={() => pick(r.item.uid)} disabled={locked} onPointerEnter={() => setHover(r.item.uid)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(r.item.uid)} onBlur={() => setHover(null)}>
                          {battery(r.kj, r.item.need)}
                          <span className="swatch" style={{ '--swatch': colorOfPart(r.item) } as CSSProperties} aria-hidden="true" />
                          {nameCell(r.item)}
                          <span className={`row-end bay-res-kj${r.item.need && r.kj < r.item.need ? ' bay-short' : ''}`}>+{r.kj} kJ{r.item.need ? <small> of {r.item.need}</small> : null}</span>
                          <span className="visually-hidden">, touching {r.blocs} PowerBloc{r.blocs > 1 ? 's' : ''}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            ) : (
              <p className="fine bay-res-none">Nothing is charged yet. Put chargeable items next to a PowerBloc&apos;s sides.</p>
            )}

            {viewing && (!!proposal.brought?.length || !!proposal.floorLeft?.length || !!proposal.noRoom?.length) && (
              <div className="bay-res-sec">
                <h3 className="label">Shop floor</h3>
                {!!proposal.brought?.length && <p className="fine">Bring in: {broughtSay(proposal.brought)}.</p>}
                {!!proposal.floorLeft?.some((f) => !proposal.noRoom?.includes(f)) && <p className="fine">Leave on the floor, they would charge or feed nothing here: {broughtSay(proposal.floorLeft.filter((f) => !proposal.noRoom?.includes(f)).map((item) => ({ item, to: 'the floor' }))).replace(/ to the floor/g, '')}.</p>}
                {!!proposal.noRoom?.length && <p className="fine">No room in your bays for: {proposal.noRoom.map((i) => i.name).join(', ')}.</p>}
              </div>
            )}

            {viewing && !!proposal.swaps?.length && (
              <div className="bay-res-sec">
                <h3 className="label">Current Converters</h3>
                {proposal.swaps.map((s) => <p key={s} className="fine">{s}</p>)}
              </div>
            )}

            {res.full.length > 0 && (
              <div className="bay-res-sec">
                <h3 className="label">Full cells</h3>
                <ul className="rows bay-res-list bay-res-idle">
                  {res.full.map((f) => (
                    <li key={f.item.uid}><button type="button" className="row" onClick={() => pick(f.item.uid)} disabled={locked}>
                      <span className="sticker tone-info">Full</span>{nameCell(f.item)}<span className="row-end fine">{fullSays(f)}</span>
                    </button></li>
                  ))}
                </ul>
                <p className="fine">Full when you saved, so charging {res.full.length > 1 ? 'them' : 'it'} adds nothing tonight.{res.full.some((f) => f.into) && ' After a swap, charge the cell that comes out.'}</p>
              </div>
            )}

            {(res.uncharged.length > 0 || res.idleBlocs.length > 0) && (
              <div className="bay-res-sec">
                <h3 className="label">Could do more</h3>
                <ul className="rows bay-res-list bay-res-idle">
                  {res.uncharged.map((it) => (
                    <li key={it.uid}><button type="button" className="row" onClick={() => pick(it.uid)} disabled={locked}>
                      <span className="sticker tone-warn">Not charged</span>{nameCell(it)}{it.need ? <span className="row-end bay-res-kj bay-short">needs {it.need} kJ</span> : null}
                    </button></li>
                  ))}
                  {res.idleBlocs.map((it) => (
                    <li key={it.uid}><button type="button" className="row" onClick={() => pick(it.uid)} disabled={locked}>
                      <span className="sticker tone-info">Idle</span><span className="row-main bay-res-name"><span>PowerBloc at column {it.x + 1}, row {it.y + 1}</span></span>
                    </button></li>
                  ))}
                </ul>
                <p className="fine">Each PowerBloc side that touches a chargeable item adds {per} kJ. {canArrange && 'Auto-arrange tries every move for you.'}</p>
              </div>
            )}

            {canArrange && !proposal && (
              <div className="bay-res-sec">
                <h3 className="label">Changes worth making</h3>
                {ideas?.for !== bay ? (
                  <>
                    <p id="bay-idea-hint" className="fine">
                      Auto-arrange only moves what you have. One more PowerBloc or Energy Cell, or one part fewer, may do better.{' '}
                      <button type="button" className="link" onClick={findIdeas} disabled={locked}>Look for a better set of parts</button>
                      {' '}or <button type="button" className="link" onClick={() => arrange(true)} disabled={locked || !canArrange}>see if another bay is worth buying</button>
                    </p>
                  </>
                ) : ideas.list === null ? (
                  <p className="fine" aria-live="polite">Trying additions and removals...</p>
                ) : ideas.list.length ? (
                  <ul className="rows bay-res-list bay-res-ideas">
                    {ideas.list.map((s) => (
                      <li key={s.text}><button type="button" className="row" onClick={() => showIdea(s)}>
                        <span className="row-main bay-res-name">{s.text}</span>
                        <span className="row-end bay-res-kj">{s.gainKj > 0 ? `+${s.gainKj} kJ` : ''}{s.gainFed > 0 ? `${s.gainKj > 0 ? ', ' : ''}+${s.gainFed} to machines` : ''}</span>
                        <Icon name="arrow" size={16} className="row-go" />
                      </button></li>
                    ))}
                  </ul>
                ) : (
                  <p className="fine" aria-live="polite">No single addition or removal adds {noticeableKj(bay)} kJ or more, or feeds a machine more.</p>
                )}
                {ideas?.for === bay && ideas.list && ideas.list.length > 0 && <p className="fine">Each one is compared with the best arrangement of what you have now. Tap one to see it on the bay.</p>}
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="has-action-bar">
        <details className="disclosure">
          <summary>Power and goal</summary>
          <fieldset disabled={locked} className="bay-settings">
            <legend className="visually-hidden">Power and goal</legend>
            <label className="bay-check">
              <input type="checkbox" checked={!!bay.psu} onChange={(e) => { setUndo(store); setRaw({ ...store, bays: store.bays.map((b) => ({ ...b, psu: e.target.checked || undefined })) }) }} />
              Commercial Grade PSU (each PowerBloc side gives 4 kJ, not 2). Loading your save sets this.
            </label>
            <p className="label">Auto-arrange aims for</p>
            <label className="bay-check"><input type="radio" name="bay-goal" checked={goal === 'machines'} onChange={() => setGoal('machines')} /> Machines&apos; power first, then the most kJ</label>
            <label className="bay-check"><input type="radio" name="bay-goal" checked={goal === 'kj'} onChange={() => setGoal('kj')} /> The most kJ in all, cells included</label>
            <p className="fine">To keep a part where it is, select it and tick Pin. A pinned part shows a dot in its corner.</p>
          </fieldset>
        </details>

        <details className="disclosure">
          <summary>Reset / example</summary>
          <fieldset disabled={locked} className="bay-reset">
            <legend>Start over</legend>
            <button type="button" onClick={() => save({ ...bay, items: [] }, 'Cleared. Undo brings it back.')}>Empty the bay</button>{' '}
            <button type="button" onClick={() => { setCustomSize(false); setKept(false); save(defaultStore(oldSpares()).bays[0], 'Back to the example layout.') }}>Load the example layout</button>
          </fieldset>
        </details>

        <details className="disclosure">
          <summary>How this works</summary>
          <p>
            Each PowerBloc gives {per} kJ a night to every chargeable item touching its sides (corners don&apos;t count){bay.psu ? ', with the Commercial Grade PSU' : ''}.{' '}
            <a href="https://gamerblurb.com/guides/probably-stolen-power-bloc-guide">PowerBloc rules (guide)</a>
          </p>
          <p>
            Tap or drag parts onto the bay; drag one off the bay to remove it. Tap a placed item, then tap an empty spot to
            move it. With a keyboard: select an item, then use the arrow keys to move it, R to turn it, Delete to remove it.
            Right-click also turns.
          </p>
          <p>
            Auto-arrange runs several searches at once and shows the best layout they find, not a proven maximum, moving as few parts as it can for that score. Try harder searches about three times as long.
            While a proposal is showing, switch between Proposed and Yours to compare before you apply it.
          </p>
          <p>Each kind of part has its own colour, the same in the parts list, on the bay and in the results. A green outline means the part is charged; a dashed border means it never takes a charge. A dot on an edge is a contact, where a PowerBloc side touches a part: {per} kJ a night each. &quot;Have 3&quot; in the parts list is how many of that part are in the bay. On a tile too small for its name, hover or focus it to read the name.</p>
          <p>
            Item sizes come from the Reference tab and from one player&apos;s Machine Bay; the items under My items are
            that player&apos;s own labels, not confirmed game names. Machines are assumed to have a cell installed; untick
            &quot;Has a cell&quot; on a selected item if it doesn&apos;t. Bay sizes:{' '}
            <a href="https://wikily.gg/probably-stolen/storage-bays">Wikily: storage bays</a>.
          </p>
        </details>
      </div>

      <div className="action-bar" role="group" aria-label="Auto-arrange">
        {/* phones: the machines figure in its tone over the total, the same story as the results head */}
        <p className={`bay-ab-say ${tone}`}>
          {power.need > 0 && !progress
            ? <><span className="bay-ab-fig"><b>{power.fed}</b> of {power.need} kJ</span><span className="bay-ab-sub">to machines · {viewKj} in all</span></>
            : <><span className="bay-ab-fig"><b>{viewKj}</b> kJ</span><span className="bay-ab-sub">{progress ? 'best so far' : viewing ? 'proposed' : 'a night'}</span></>}
        </p>
        <span className="bay-ab-btns">
          {proposal && <button type="button" onClick={closeProposal}>Keep mine</button>}
          {primaryButton}
        </span>
      </div>
    </div>
  )
}
