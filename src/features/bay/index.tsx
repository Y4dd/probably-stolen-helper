import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import {
  canPlace, CATALOG, defaultStore, dims, firstFree, fromCatalog, isExample, MAX_SIZE, newUid, normalizeStore, PRESETS,
  fedKj, scoreBay, shapeCells, STORE_KEY, type Bay, type BayItem, type BayStore, type CatalogItem, type PlaceProblem, type Rot,
} from './model'
import { EFFORT, NOTICEABLE_KJ, type Suggestion } from './solver'
import { MY_ITEMS, paletteGroups, shortLabel } from './palette'
import { results } from './results'
import { links } from './links'
import { partColor } from './parts'
import { Icon } from '../../lib/Icon'
import { openSaveLoader } from '../../lib/save/open'
import './bay.css'

type Drag = { item: BayItem; fromGrid: boolean; ox: number; oy: number; sx: number; sy: number; px: number; py: number; moved: boolean; at?: { inside: boolean; x: number; y: number } }
type Proposal = { items: BayItem[]; kj: number; from: number; value: number; fromValue: number; text?: string }

// Parts read from a save keep the save's own ids ("powerblock"), so match them to the catalog by name:
// one part, one colour in the parts list, on the bay and in the results.
// shortcut: view-only, so Tonight and Energy still colour by raw id; move this into parts.ts partColor to fix it everywhere.
const catalogIdOf = (it: Pick<BayItem, 'catalogId' | 'name'>) => CATALOG.find((c) => c.name === it.name)?.catalogId ?? it.catalogId
const colorOf = (it: Pick<BayItem, 'catalogId' | 'name'>) => partColor(catalogIdOf(it))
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
  const bay = store.bays[store.active]
  const [undo, setUndo] = useState<BayStore | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [hint, setHint] = useState('')
  const [drag, setDrag] = useState<Drag | null>(null)
  const [effort, setEffort] = useLocalStorage<keyof typeof EFFORT>('bay:effort', 'normal')
  const [kept, setKept] = useLocalStorage('bay:exampleKept', false)
  const [query, setQuery] = useState('')
  const [hover, setHover] = useState<string | null>(null)
  const [progress, setProgress] = useState<{ it: number; total: number; kj: number } | null>(null)
  const [proposal, setProposal] = useState<Proposal | null>(null)
  const [peek, setPeek] = useState(false) // during a proposal: look at your own layout again before deciding
  const closeProposal = () => { setProposal(null); setPeek(false) }
  const customFold = useRef<HTMLDetailsElement>(null)
  const [custom, setCustom] = useState({ name: '', w: 2, h: 2, chargeable: true })
  const gridRef = useRef<HTMLDivElement>(null)
  const worker = useRef<Worker | null>(null)
  const justDragged = useRef(false)
  const focusNext = useRef<string | null>(null)

  const { kj, value } = useMemo(() => scoreBay(bay), [bay])
  const [ideas, setIdeas] = useState<{ for: Bay; list: Suggestion[] | null } | null>(null)
  const locked = !!progress || !!proposal
  const sel = bay.items.find((i) => i.uid === selected)

  useEffect(() => () => worker.current?.terminate(), [])
  // move keyboard focus to a just-placed item once it is rendered
  useEffect(() => {
    if (!focusNext.current) return
    gridRef.current?.querySelector<HTMLElement>(`[data-uid="${focusNext.current}"]`)?.focus()
    focusNext.current = null
  })

  const save = (next: Bay, msg = '') => {
    setUndo(store)
    setRaw({ ...store, bays: store.bays.map((b, i) => (i === store.active ? next : b)) })
    setHint(msg)
  }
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
    <label>
      {dim === 'w' ? 'Width' : 'Height'}{' '}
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
  const canArrange = bay.items.some((i) => i.kind === 'bloc') && bay.items.some((i) => i.kind === 'target')
  const best = useRef<Proposal | null>(null)
  const stop = () => {
    worker.current?.terminate()
    worker.current = null
    setProgress(null)
  }
  // Stop keeps the best layout found so far.
  const finish = (msg: string) => {
    stop()
    const b = best.current
    if (b && b.value > b.fromValue) setProposal(b)
    else setHint(msg)
  }
  const arrange = () => {
    stop()
    const total = effort === 'thorough' ? EFFORT.thorough : EFFORT.normal
    const w = new Worker(new URL('./bay.worker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    setProgress({ it: 0, total, kj })
    setHint('')
    best.current = null
    w.onmessage = (e: MessageEvent<{ type: string; it: number; kj: number; value: number; items: BayItem[] }>) => {
      const m = e.data
      if (!best.current || m.value > best.current.value) best.current = { items: m.items, kj: m.kj, from: kj, value: m.value, fromValue: value }
      if (m.type === 'progress') return setProgress({ it: m.it, total, kj: m.kj })
      finish(`Your layout is already the best one found (${kj} kJ per night). Run it again to try another search.`)
    }
    w.onerror = () => { stop(); setHint('Auto-arrange failed to run in this browser.') }
    w.postMessage({ bay, seed: Math.floor(Math.random() * 2 ** 31), iterations: total })
  }
  // what-ifs: add a bloc or a cell, or take out an item that takes no charge
  const findIdeas = () => {
    stop()
    const w = new Worker(new URL('./bay.worker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    const forBay = bay
    setIdeas({ for: forBay, list: null })
    w.onmessage = (e: MessageEvent<{ list: Suggestion[] }>) => { w.terminate(); worker.current = null; setIdeas({ for: forBay, list: e.data.list }) }
    w.onerror = () => { w.terminate(); setIdeas(null); setHint('Suggestions failed to run in this browser.') }
    w.postMessage({ mode: 'suggest', bay, seed: Math.floor(Math.random() * 2 ** 31), iterations: EFFORT.normal / 3 })
  }
  const showIdea = (s: Suggestion) => {
    const gains = [s.gainKj > 0 && `${s.gainKj} kJ more`, s.gainFed > 0 && `${s.gainFed} kJ more to machines`].filter(Boolean).join(' and ')
    setProposal({ items: s.items, kj: s.kj, from: kj, value: 0, fromValue: 0, text: `${s.text}: ${s.kj} kJ per night, ${gains} than the best arrangement of what you have now.` })
  }
  const fedNow = fedKj(bay.items)

  const viewing = !!proposal && !peek
  const shown = viewing ? proposal.items : bay.items
  const res = useMemo(() => results({ items: shown }), [shown])
  const shownCharged = new Map(res.charged.map((r) => [r.item.uid, r.blocs]))
  const shownLinks = useMemo(() => links(shown), [shown])
  const lit = hover ?? (locked ? null : selected) // the part whose PowerBloc contacts light up
  const freeCells = bay.w * bay.h - shown.reduce((n, it) => n + shapeCells(it).length, 0)
  // what a selected part is doing: how many PowerBlocs feed it, or how many parts it feeds
  const selSays = (it: BayItem) => {
    const n = shownLinks.filter((l) => l.bloc === it.uid || l.target === it.uid).length
    if (it.kind === 'bloc') return n ? `feeds ${n} part${n > 1 ? 's' : ''}, +${n * 2} kJ` : 'feeds nothing here'
    if (it.kind === 'other') return 'never charged'
    return n ? `+${n * 2} kJ from ${n} PowerBloc${n > 1 ? 's' : ''}` : 'not charged'
  }
  const { pinned, groups } = paletteGroups(CATALOG, query)
  const chip = (c: CatalogItem) => {
    const shape = fromCatalog(c)
    const px = Math.max(3, Math.min(8, Math.floor(28 / Math.max(c.w, c.h)))) // preview fits a 28px box
    const n = bay.items.filter((i) => catalogIdOf(i) === c.catalogId).length
    return (
      <li key={c.catalogId}>
        <button type="button" className="bay-chip" disabled={locked} onClick={() => addFromPalette(c)} onPointerDown={(e) => startDrag(e, shape, false)} title={`${c.name}, ${c.w} x ${c.h}${n ? `, ${n} in the bay` : ''}. Tap to add, or drag onto the bay.`}>
          <span className="bay-chip-box" aria-hidden="true">
            <span className="bay-chip-shape" style={{ width: c.w * px, height: c.h * px, '--part': partColor(c.catalogId) } as CSSProperties}>
              {shapeCells(shape).map(([x, y]) => <i key={`${x},${y}`} style={{ left: x * px, top: y * px, width: px - 1, height: px - 1 }} />)}
            </span>
          </span>
          <span className="bay-chip-name">{c.name}</span>
          <span className="bay-dim">{c.w} x {c.h}</span>
          {n > 0 && <span className="bay-chip-n">{n}<span className="visually-hidden"> in the bay</span></span>}
        </button>
      </li>
    )
  }
  const pick = (uid: string) => { if (!locked) focusItem(uid) }
  const pips = (n: number) => (
    <span className="bay-pips" aria-hidden="true">{[0, 1, 2, 3].map((i) => <i key={i} className={i < n ? 'on' : ''} />)}</span>
  )

  // number repeated names in reading order, so "Energy Cell 2" in the list matches one tile
  const dupNo = (it: BayItem) => {
    const same = shown.filter((o) => o.name === it.name).sort((p, q) => p.y - q.y || p.x - q.x)
    return same.length > 1 ? ` ${same.indexOf(it) + 1}` : ''
  }

  const example = isExample(bay) && !kept

  const viewKj = progress ? progress.kj : res.kj
  const fed = fedKj(shown)
  const short = fed.need - fed.fed
  const applyProposal = () => {
    if (!proposal) return
    save({ ...bay, items: proposal.items }, `Applied: ${proposal.kj} kJ per night.`)
    closeProposal()
  }
  // One lit button, three jobs in turn: Auto-arrange, Stop while it searches, Apply on a proposal.
  const primary = progress
    ? { label: 'Stop', run: () => finish('Stopped before finding anything better.'), off: false }
    : proposal
      ? { label: 'Apply', run: applyProposal, off: false }
      : { label: 'Auto-arrange', run: arrange, off: !canArrange }
  const primaryButton = (
    <button type="button" className="primary" onClick={primary.run} disabled={primary.off} title={primary.off ? 'Add a PowerBloc and something to charge first' : undefined}>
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
    <div className={`bay${example ? ' has-example' : ''}${viewKj ? '' : ' is-zero'}`}>
      <h2 className="visually-hidden">Machine Bay</h2>

      {example && (
        <div className="callout tone-info bay-example" role="group" aria-label="Example bay">
          <p><span className="sticker tone-info">Example</span> This bay is an example, not yours.<span className="bay-example-more"> Load your save to bring yours in.</span></p>
          <span className="bay-example-btns">
            <button type="button" onClick={openSaveLoader}>Load my save</button>
            <button type="button" disabled={locked} onClick={() => save({ ...bay, items: [] }, 'Emptied. Undo brings the example back.')}>Start empty</button>
            <button type="button" className="quiet" onClick={() => setKept(true)}>Keep it</button>
          </span>
        </div>
      )}

      <div className="bay-desk">
        <section className="win bay-parts" aria-labelledby="bay-parts-title">
          <div className="win-title"><span id="bay-parts-title">Parts</span></div>
          <label className="bay-find">
            <span className="visually-hidden">Find a part</span>
            <Icon name="search" size={16} />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a part" />
          </label>
          <div className="bay-tray no-strike" role="group" aria-label="Parts: tap to add, or drag onto the bay">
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
                  type="button" className="bay-link"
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
          <details className="bay-custom" ref={customFold}>
            <summary><Icon name="chevron" size={16} /> Custom item</summary>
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
                <button type="submit" className="bay-plain">Add to bay</button>
              </fieldset>
            </form>
          </details>
        </section>

        <section className="win bay-window" aria-label={bay.name}>
          <div className="win-title">
            <span>{bay.name}</span>
            <span className="win-meta" aria-live="polite"><b key={viewKj} className="bay-tick">{viewKj}</b> kJ<span className="bay-per"> {progress ? 'best so far' : viewing ? 'proposed' : 'per night'}</span></span>
          </div>

          <div className={`toolbar bay-bar${progress ? ' is-busy' : proposal ? ' is-proposal' : ''}`}>
            {progress ? (
              <p className="bay-bar-say">
                <progress value={progress.it} max={progress.total} aria-label="Search progress" /> <span>Searching for a better layout</span>
              </p>
            ) : proposal ? (
              <div className="seg" role="group" aria-label="Show on the bay">
                <button type="button" aria-pressed={!peek} onClick={() => setPeek(false)}>Proposed</button>
                <button type="button" aria-pressed={peek} onClick={() => setPeek(true)}>Yours</button>
              </div>
            ) : (
              <>
                <label className="bay-size" title="Bay size">
                  <span className="visually-hidden">Bay size</span>
                  <span className="bay-size-face" aria-hidden="true"><span className="fine">Size</span> {bay.w} x {bay.h} <Icon name="chevron" size={16} /></span>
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
                {customSize && <>{sizeInput('w')}{sizeInput('h')}</>}
                {store.bays.length > 1 && (
                  <label>
                    Show{' '}
                    <select value={store.active} onChange={(e) => { setRaw({ ...store, active: Number(e.target.value) }); setSelected(null) }}>
                      {store.bays.map((b, i) => <option key={i} value={i}>{b.name} ({i + 1})</option>)}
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
                <label className="bay-longer bay-check" title="About three times as long, for a better chance at the best layout">
                  <input type="checkbox" checked={effort === 'thorough'} onChange={(e) => setEffort(e.target.checked ? 'thorough' : 'normal')} /> Search longer
                </label>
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
                const label = `${it.name} at column ${it.x + 1}, row ${it.y + 1}` + (it.kind === 'bloc' ? ', PowerBloc' : n ? `, charged by ${n} PowerBloc${n > 1 ? 's' : ''} (+${n * 2} kJ)` : it.kind === 'target' ? ', not charged' : '')
                return (
                  <button
                    key={it.uid} type="button" data-uid={it.uid} aria-label={label} title={label} disabled={locked} tabIndex={locked ? -1 : 0}
                    className={`bay-item bay-k-${it.kind}${n ? ' bay-charged' : ''}${hover === it.uid ? ' bay-hint' : ''}${d.w < 2 || d.h < 2 ? ' bay-small' : ''}${it.cells ? ' bay-masked' : ''}${drag?.item.uid === it.uid ? ' bay-dragging' : ''}${drag?.moved && drag.item.uid === it.uid ? ' bay-lifted' : ''}${selected === it.uid && !locked ? ' bay-selected' : ''}`}
                    style={{ '--part': colorOf(it), left: `calc(${it.x} * var(--bay-cell))`, top: `calc(${it.y} * var(--bay-cell))`, width: `calc(${d.w} * var(--bay-cell))`, height: `calc(${d.h} * var(--bay-cell))` } as CSSProperties}
                    onFocus={() => setSelected(it.uid)}
                    onPointerDown={(e) => startDrag(e, it, true)}
                    onKeyDown={(e) => onItemKey(e, it)}
                    onContextMenu={(e) => { e.preventDefault(); if (!drag && !locked) tryPut(turn(it)) }}
                  >
                    {it.cells && <Shape item={{ ...it, x: 0, y: 0 }} className="bay-mask" />}
                    <span className="bay-label">{shortLabel(it.name, n > 0 && (d.w < 2 || d.h < 2) ? Math.max(1, d.w - 1) : d.w)}</span>
                    {n > 0 && <b className="bay-gain">+{n * 2}</b>}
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

          <div className="bay-strip">
            {sel && !locked ? (
              <div className="bay-focus is-sel" role="group" aria-label={`Selected: ${sel.name}`}>
                <span className="bay-sel-name">
                  <span className="swatch" style={{ '--swatch': colorOf(sel) } as CSSProperties} aria-hidden="true" />
                  <strong>{sel.name}</strong>
                  <span className="fine">{sel.w} x {sel.h}, {selSays(sel)}</span>
                </span>
                {sel.kind !== 'bloc' && sel.catalogId !== 'energy-cell' && (
                  <label className="bay-check">
                    <input type="checkbox" checked={sel.kind === 'target'} onChange={(e) => save({ ...bay, items: bay.items.map((o) => (o.uid === sel.uid ? { ...o, kind: e.target.checked ? 'target' : 'other' } : o)) })} />{' '}
                    Has an energy cell
                  </label>
                )}
                <span className="bay-strip-actions">
                  <button type="button" onClick={() => tryPut(turn(sel))} aria-keyshortcuts="R">Turn <span className="kbd" aria-hidden="true">R</span></button>
                  <button type="button" onClick={() => remove(sel)} aria-keyshortcuts="Delete">Remove <span className="kbd" aria-hidden="true">Del</span></button>
                </span>
              </div>
            ) : proposal ? (
              <div className="bay-focus is-proposal" role="status">
                <span className="sticker tone-ok">{proposal.text ? 'Idea' : 'Found'}</span>
                {proposal.text ? <p>{proposal.text}</p> : <p>
                  A layout with <strong>{proposal.kj} kJ</strong> per night
                  {proposal.kj > proposal.from ? <>, {proposal.kj - proposal.from} more than yours</> : proposal.kj < proposal.from ? <>, {proposal.from - proposal.kj} less than yours</> : ''}
                  {(() => { const g = fedKj(proposal.items).fed - fedNow.fed; return g > 0 ? <>, and machines get {g} kJ more of the power they draw</> : null })()}.
                </p>}
              </div>
            ) : progress ? (
              <div className="bay-focus"><p><strong>Searching.</strong> <span className="fine">Parts stay put until it is done. Stop keeps the best layout found so far.</span></p></div>
            ) : (
              <div className="bay-focus">
                <p className="bay-facts"><strong>{shown.length} part{shown.length === 1 ? '' : 's'}</strong>, {freeCells} of {bay.w * bay.h} cells free</p>
                <p className="fine bay-keys">
                  <span className="bay-keys-touch">Tap a part on the bay to move, turn or remove it.</span>
                  <span className="bay-keys-fine">
                    Select a part, then <span><span className="kbd">Arrows</span> move</span> <span><span className="kbd">R</span> turn</span> <span><span className="kbd">Del</span> remove</span>
                  </span>
                </p>
              </div>
            )}
            <div className="bay-strip-foot">
              <p className="bay-status" aria-live="polite">
                {status || (sel && !locked ? `Tap an empty spot to move ${sel.name} there.` : locked ? '' : canArrange || !shown.length ? 'Tap a part to add it, or drag it onto the bay.' : 'Auto-arrange needs a PowerBloc and something to charge. Tap a part to add it.')}
                {!ghost && hint.startsWith('Removed') && undo && !locked && <> <button type="button" className="bay-link" onClick={undoLast}>Undo</button></>}
              </p>
              <ul className="bay-key" aria-label="Key">
                <li><span className="bay-key-charged" aria-hidden="true" /> Charged</li>
                <li><b className="bay-gain">+2</b> kJ it gets</li>
                <li><i className="bay-pip" aria-hidden="true" /> PowerBloc contact</li>
                <li><span className="bay-key-never" aria-hidden="true" /> Never charged</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="win bay-results" aria-labelledby="bay-res-title">
          <div className="win-title"><span id="bay-res-title">{viewing ? 'Proposed layout' : 'Where your kJ comes from'}</span></div>
          <div className="bay-res-body">
            <div className="bay-res-head">
              <p className="bay-res-total">
                <b className="big-num">{res.kj}</b> kJ a night
                {viewing && proposal.kj !== proposal.from
                  ? <span className="sticker tone-ok bay-res-diff">{proposal.kj > proposal.from ? '+' : '-'}{Math.abs(proposal.kj - proposal.from)} kJ vs yours</span>
                  : res.charged.length > 0 && <span className="fine"> from {res.charged.length} part{res.charged.length > 1 ? 's' : ''}</span>}
              </p>
              {res.charged.length > 0 && (
                <div className="bay-res-bar" aria-hidden="true">
                  {res.charged.map((r) => <span key={r.item.uid} style={{ flexGrow: r.kj, '--part': colorOf(r.item) } as CSSProperties} className={selected === r.item.uid || hover === r.item.uid ? 'on' : ''} />)}
                </div>
              )}
              {fed.need > 0 && (
                <div className={`bay-fed ${short > 0 ? 'tone-warn' : 'tone-ok'}`}>
                  <p>
                    <span className={`sticker ${short > 0 ? 'tone-warn' : 'tone-ok'}`}>{short > 0 ? `Short ${short} kJ` : 'All fed'}</span>{' '}
                    Machines get <b>{fed.fed}</b> of the {fed.need} kJ they draw a night.
                  </p>
                  <div className={`meter ${short > 0 ? 'tone-warn' : 'tone-ok'}`} style={{ '--value': `${Math.round((fed.fed / fed.need) * 100)}%` } as CSSProperties} aria-hidden="true"><span /></div>
                  {short > 0 && <p className="fine">Auto-arrange feeds them first.</p>}
                </div>
              )}
            </div>

            {res.charged.length > 0 ? (
              <ul className="rows bay-res-list">
                {res.charged.map((r) => (
                  <li key={r.item.uid}>
                    <button type="button" className={`row${selected === r.item.uid && !locked ? ' on' : ''}`} onClick={() => pick(r.item.uid)} disabled={locked} onPointerEnter={() => setHover(r.item.uid)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(r.item.uid)} onBlur={() => setHover(null)}>
                      {pips(r.blocs)}
                      <span className="swatch" style={{ '--swatch': colorOf(r.item) } as CSSProperties} aria-hidden="true" />
                      <span className="row-main bay-res-name">{r.item.name}{dupNo(r.item)}</span>
                      <span className="row-end bay-res-kj">+{r.kj} kJ{r.item.need ? <small className={r.kj < r.item.need ? 'bay-short' : ''}> of {r.item.need}</small> : null}</span>
                      <span className="visually-hidden">, touching {r.blocs} PowerBloc{r.blocs > 1 ? 's' : ''}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="fine bay-res-none">Nothing is charged yet. Put chargeable items next to a PowerBloc&apos;s sides.</p>
            )}

            {(res.uncharged.length > 0 || res.idleBlocs.length > 0) && (
              <div className="bay-res-sec">
                <h3 className="label">Could do more</h3>
                <ul className="rows bay-res-list bay-res-idle">
                  {res.uncharged.map((it) => (
                    <li key={it.uid}><button type="button" className="row" onClick={() => pick(it.uid)} disabled={locked}>
                      <span className="sticker tone-warn">Not charged</span><span className="row-main bay-res-name">{it.name}{dupNo(it)}</span>{it.need ? <span className="row-end bay-res-kj bay-short">needs {it.need} kJ</span> : null}
                    </button></li>
                  ))}
                  {res.idleBlocs.map((it) => (
                    <li key={it.uid}><button type="button" className="row" onClick={() => pick(it.uid)} disabled={locked}>
                      <span className="sticker tone-info">Idle</span><span className="row-main bay-res-name">PowerBloc at column {it.x + 1}, row {it.y + 1}</span>
                    </button></li>
                  ))}
                </ul>
                <p className="fine">Each PowerBloc side that touches a chargeable item adds 2 kJ. {canArrange && 'Auto-arrange tries every move for you.'}</p>
              </div>
            )}

            {canArrange && !proposal && (
              <div className="bay-res-sec">
                <h3 className="label">Changes worth making</h3>
                {ideas?.for !== bay ? (
                  <>
                    <button type="button" onClick={findIdeas} disabled={locked} aria-describedby="bay-idea-hint">Find improvements</button>
                    <p id="bay-idea-hint" className="fine">Checks if one more PowerBloc or Energy Cell, or one part fewer, would help. Auto-arrange only moves what you have.</p>
                  </>
                ) : ideas.list === null ? (
                  <p className="fine" aria-live="polite">Trying additions and removals...</p>
                ) : ideas.list.length ? (
                  <ul className="rows bay-res-list bay-res-ideas">
                    {ideas.list.map((s) => (
                      <li key={s.text}><button type="button" className="row" onClick={() => showIdea(s)}>
                        <span className="row-main bay-res-name">{s.text}</span>
                        <span className="row-end bay-res-kj">{s.gainKj > 0 ? `+${s.gainKj} kJ` : ''}{s.gainFed > 0 ? `${s.gainKj > 0 ? ', ' : ''}+${s.gainFed} to machines` : ''}</span>
                      </button></li>
                    ))}
                  </ul>
                ) : (
                  <p className="fine" aria-live="polite">No single addition or removal adds {NOTICEABLE_KJ} kJ or more, or feeds a machine more.</p>
                )}
                {ideas?.for === bay && ideas.list && ideas.list.length > 0 && <p className="fine">Each one is compared with the best arrangement of what you have now. Tap one to see it on the bay.</p>}
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="has-action-bar">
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
            Each PowerBloc gives 2 kJ a night to every chargeable item touching its sides (corners don&apos;t count).{' '}
            <a href="https://gamerblurb.com/guides/probably-stolen-power-bloc-guide">PowerBloc rules (guide)</a>
          </p>
          <p>
            Tap or drag parts onto the bay; drag one off the bay to remove it. Tap a placed item, then tap an empty spot to
            move it. With a keyboard: select an item, then use the arrow keys to move it, R to turn it, Delete to remove it.
            Right-click also turns.
          </p>
          <p>
            Auto-arrange shows the best layout it finds, not a proven maximum. Search longer takes about three times as long.
            While a proposal is showing, switch between Proposed and Yours to compare before you apply it.
          </p>
          <p>Each kind of part has its own colour, the same in the parts list, on the bay and in the results. A green outline means the part is charged; a dashed border means it never takes a charge. The number on a part in the list is how many are in the bay.</p>
          <p>
            Item sizes come from the Reference tab and from one player&apos;s Machine Bay; the items under My items are
            that player&apos;s own labels, not confirmed game names. Machines are assumed to have a cell installed; untick
            &quot;Has an energy cell&quot; on a selected item if it doesn&apos;t. Bay sizes:{' '}
            <a href="https://wikily.gg/probably-stolen/storage-bays">Wikily: storage bays</a>.
          </p>
        </details>
      </div>

      <div className="action-bar" role="group" aria-label="Auto-arrange">
        <span className="bay-ab-say"><b>{viewKj}</b> kJ {progress ? 'best so far' : viewing ? 'proposed' : 'a night'}</span>
        <span className="bay-ab-btns">
          {proposal && <button type="button" onClick={closeProposal}>Keep mine</button>}
          {primaryButton}
        </span>
      </div>
    </div>
  )
}
