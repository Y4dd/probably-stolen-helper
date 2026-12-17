import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { SaveImport } from '../../lib/save/SaveImport'
import {
  canPlace, CATALOG, defaultStore, dims, firstFree, fromCatalog, MAX_SIZE, newUid, normalizeStore, PRESETS,
  scoreBay, shapeCells, STORE_KEY, type Bay, type BayItem, type BayStore, type CatalogItem, type PlaceProblem, type Rot,
} from './model'
import { EFFORT } from './solver'
import './bay.css'

type Drag = { item: BayItem; fromGrid: boolean; ox: number; oy: number; sx: number; sy: number; px: number; py: number; moved: boolean; at?: { inside: boolean; x: number; y: number } }
type Proposal = { items: BayItem[]; kj: number; from: number }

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
  const [seed, setSeed] = useState('')
  const [progress, setProgress] = useState<{ it: number; total: number; kj: number } | null>(null)
  const [proposal, setProposal] = useState<Proposal | null>(null)
  const [custom, setCustom] = useState({ name: '', w: 2, h: 2, chargeable: true })
  const gridRef = useRef<HTMLDivElement>(null)
  const worker = useRef<Worker | null>(null)
  const justDragged = useRef(false)
  const focusNext = useRef<string | null>(null)

  const { kj, charged } = useMemo(() => scoreBay(bay), [bay])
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
      justDragged.current = !drag.fromGrid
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
    if (stuck.length) return setHint(`${stuck.length} item${stuck.length > 1 ? 's' : ''} would be outside a ${w} x ${h} bay. Move or remove ${stuck.length > 1 ? 'them' : 'it'} first (or empty the bay under More options).`)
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
    if (b && b.kj > b.from) setProposal(b)
    else setHint(msg)
  }
  const arrange = () => {
    stop()
    const total = EFFORT[effort]
    const w = new Worker(new URL('./bay.worker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    setProgress({ it: 0, total, kj })
    setHint('')
    best.current = null
    w.onmessage = (e: MessageEvent<{ type: string; it: number; kj: number; items: BayItem[] }>) => {
      const m = e.data
      if (!best.current || m.kj > best.current.kj) best.current = { items: m.items, kj: m.kj, from: kj }
      if (m.type === 'progress') return setProgress({ it: m.it, total, kj: m.kj })
      finish(`Your layout is already the best one found (${kj} kJ per night). Try again for another attempt.`)
    }
    w.onerror = () => { stop(); setHint('Auto-arrange failed to run in this browser.') }
    const s = seed.trim() === '' ? Math.floor(Math.random() * 2 ** 31) : Math.trunc(Number(seed)) || 0
    w.postMessage({ bay, seed: s, iterations: total })
  }

  const shown = proposal ? proposal.items : bay.items
  const shownCharged = proposal ? scoreBay({ items: proposal.items }).charged : charged
  const palette = (group: CatalogItem['group']) =>
    CATALOG.filter((c) => c.group === group).map((c) => (
      <li key={c.catalogId}>
        <button type="button" className="bay-pal" disabled={locked} onClick={() => addFromPalette(c)} onPointerDown={(e) => startDrag(e, fromCatalog(c), false)}>
          <span className={`bay-swatch bay-k-${c.kind}`} aria-hidden="true" /> {c.name} <span className="bay-dim">{c.w} x {c.h}{c.cells ? ' L' : ''}</span>
        </button>
      </li>
    ))

  return (
    <div className="bay">
      <h2>Machine Bay</h2>
      <div className="bay-top">
        <label>
          Bay{' '}
          <select
            value={customSize ? 'custom' : presetIdx} disabled={locked}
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
            <select value={store.active} disabled={locked} onChange={(e) => { setRaw({ ...store, active: Number(e.target.value) }); setSelected(null) }}>
              {store.bays.map((b, i) => <option key={i} value={i}>{b.name} ({i + 1})</option>)}
            </select>
          </label>
        )}
        <p className="bay-kj" aria-live="polite"><strong>{kj}</strong> kJ per night</p>
        {progress ? (
          <button type="button" className="bay-primary" onClick={() => finish('Stopped before finding anything better.')}>Stop</button>
        ) : (
          <button type="button" className="bay-primary" onClick={arrange} disabled={locked || !canArrange} title={canArrange ? undefined : 'Add a PowerBloc and something to charge first'}>
            Auto-arrange
          </button>
        )}
        {undo && !locked && <button type="button" onClick={() => { setRaw(undo); setUndo(null); setHint('Undone.'); setSelected(null) }}>Undo</button>}
      </div>

      {progress && (
        <p aria-live="polite"><progress value={progress.it} max={progress.total} /> Searching... best so far {progress.kj} kJ per night</p>
      )}
      {proposal && (
        <div className="bay-proposal" role="group" aria-label="Auto-arrange result">
          <p>Found a layout with <strong>{proposal.kj} kJ</strong> per night (yours: {proposal.from} kJ). It is shown below.</p>
          <button type="button" className="bay-primary" onClick={() => { save({ ...bay, items: proposal.items }, `Applied: ${proposal.kj} kJ per night.`); setProposal(null) }}>Apply</button>
          <button type="button" onClick={() => setProposal(null)}>Keep mine</button>
        </div>
      )}

      <div className="bay-main">
        <div className="bay-palette">
          <h3>Drag onto the bay</h3>
          <ul>{palette('basic')}{palette('yours')}</ul>
          <details>
            <summary>More machines</summary>
            <ul>{palette('machines')}</ul>
          </details>
        </div>

        <div className="bay-board">
          <div
            ref={gridRef}
            className={`bay-grid${locked ? ' bay-locked' : ''}`}
            style={{ width: `calc(${bay.w} * var(--bay-cell))`, height: `calc(${bay.h} * var(--bay-cell))` }}
            aria-label={`${bay.name}, ${bay.w} wide by ${bay.h} tall`}
            role="group"
            onPointerDown={(e) => e.target === e.currentTarget && setSelected(null)}
          >
            {shown.map((it) => {
              const n = shownCharged.get(it.uid) ?? 0
              const d = dims(it)
              const label = `${it.name} at column ${it.x + 1}, row ${it.y + 1}` + (it.kind === 'bloc' ? ', PowerBloc' : n ? `, charged by ${n} PowerBloc${n > 1 ? 's' : ''} (+${n * 2} kJ)` : it.kind === 'target' ? ', not charged' : '')
              return (
                <button
                  key={it.uid} type="button" data-uid={it.uid} aria-label={label} title={label} disabled={locked} tabIndex={locked ? -1 : 0}
                  className={`bay-item bay-k-${it.kind}${n ? ' bay-charged' : ''}${it.cells ? ' bay-masked' : ''}${drag?.moved && drag.item.uid === it.uid ? ' bay-lifted' : ''}${selected === it.uid && !locked ? ' bay-selected' : ''}`}
                  style={{ left: `calc(${it.x} * var(--bay-cell))`, top: `calc(${it.y} * var(--bay-cell))`, width: `calc(${d.w} * var(--bay-cell))`, height: `calc(${d.h} * var(--bay-cell))` }}
                  onFocus={() => setSelected(it.uid)}
                  onPointerDown={(e) => startDrag(e, it, true)}
                  onKeyDown={(e) => onItemKey(e, it)}
                  onContextMenu={(e) => { e.preventDefault(); if (!drag && !locked) tryPut(turn(it)) }}
                >
                  {it.cells && <Shape item={{ ...it, x: 0, y: 0 }} className="bay-mask" />}
                  <span className="bay-label">{it.kind === 'bloc' ? 'PB' : it.name}{n > 0 && <b> +{n * 2}</b>}</span>
                </button>
              )
            })}
            {ghost?.inside && <Shape item={ghost.item} className={`bay-ghost ${ghost.problem ? 'bay-bad' : 'bay-ok'}`} />}
          </div>
          <p className="bay-status" aria-live="polite">{status || ' '}</p>
        </div>
      </div>

      {sel && !locked && (
        <div className="bay-selpanel" role="group" aria-label={`Selected: ${sel.name}`}>
          <strong>{sel.name}</strong> <span className="bay-dim">{sel.w} x {sel.h}</span>
          {sel.kind !== 'bloc' && (
            <label>
              <input type="checkbox" checked={sel.kind === 'target'} onChange={(e) => save({ ...bay, items: bay.items.map((o) => (o.uid === sel.uid ? { ...o, kind: e.target.checked ? 'target' : 'other' } : o)) })} />{' '}
              Has an energy cell (gets charged)
            </label>
          )}
          <button type="button" onClick={() => tryPut(turn(sel))}>Turn (R)</button>
          <button type="button" onClick={() => remove(sel)}>Remove (Del)</button>
        </div>
      )}

      <p className="muted">
        Drag items onto the bay; drag one off the bay to remove it. Click an item, then use the arrow keys to move it, R to turn it, Delete to remove it. Right-click also turns.
        Each PowerBloc gives 2 kJ a night to every chargeable item touching its sides (corners don't count).{' '}
        <a href="https://gamerblurb.com/guides/probably-stolen-power-bloc-guide">PowerBloc rules (guide)</a>
      </p>
      <ul className="bay-legend" aria-label="Legend">
        <li><span className="bay-swatch bay-k-bloc" aria-hidden="true" /> PowerBloc</li>
        <li><span className="bay-swatch bay-k-target bay-charged" aria-hidden="true" /> Charged (number = kJ it gets)</li>
        <li><span className="bay-swatch bay-k-target" aria-hidden="true" /> Chargeable, not touching a PowerBloc</li>
        <li><span className="bay-swatch bay-k-other" aria-hidden="true" /> Never charged</li>
      </ul>

      <SaveImport onImportBay={(b) => save(b, `Loaded ${b.name} from your save. Undo brings back your previous layout.`)} />

      <details className="bay-more">
        <summary>More options</summary>
        <div className="bay-more-body">
          <fieldset>
            <legend>Auto-arrange</legend>
            <label>
              Effort{' '}
              <select value={effort} onChange={(e) => setEffort(e.target.value as keyof typeof EFFORT)}>
                <option value="quick">Quick</option>
                <option value="normal">Normal</option>
                <option value="thorough">Thorough (slower)</option>
              </select>
            </label>
            <label>
              Seed{' '}
              <input type="number" value={seed} placeholder="random" onChange={(e) => setSeed(e.target.value)} />
            </label>
            <p className="bay-dim">The same seed repeats the same search. Results are the best found, not a proven maximum.</p>
          </fieldset>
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
              <legend>Custom item</legend>
              <label>Name <input value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} placeholder="Custom item" /></label>
              <label>Width <input type="number" min={1} max={MAX_SIZE} value={custom.w} onChange={(e) => setCustom({ ...custom, w: Number(e.target.value) })} /></label>
              <label>Height <input type="number" min={1} max={MAX_SIZE} value={custom.h} onChange={(e) => setCustom({ ...custom, h: Number(e.target.value) })} /></label>
              <label><input type="checkbox" checked={custom.chargeable} onChange={(e) => setCustom({ ...custom, chargeable: e.target.checked })} /> Chargeable</label>
              <button type="submit">Add to bay</button>
            </fieldset>
          </form>
          <fieldset disabled={locked}>
            <legend>Start over</legend>
            <button type="button" onClick={() => save({ ...bay, items: [] }, 'Cleared. Undo brings it back.')}>Empty the bay</button>{' '}
            <button type="button" onClick={() => { setCustomSize(false); save(defaultStore(oldSpares()).bays[0], 'Back to the example layout.') }}>Load the example layout</button>
          </fieldset>
          <p className="bay-dim">
            Item sizes come from the Reference tab and from one player&apos;s Machine Bay. Machines are assumed to have a cell installed; untick
            &quot;Has an energy cell&quot; on a selected item if it doesn&apos;t. Bay sizes: <a href="https://wikily.gg/probably-stolen/storage-bays">Wikily: storage bays</a>.
          </p>
        </div>
      </details>
    </div>
  )
}
