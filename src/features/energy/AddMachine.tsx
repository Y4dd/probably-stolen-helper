import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Icon } from '../../lib/Icon'
import { MACHINE_PRESETS } from './data'
import { machineColor } from './meter'

/** The value picked for "Other machine": the player types its numbers in the row. */
export const OTHER = '__custom'

const OPTIONS = [
  ...MACHINE_PRESETS.map((p) => ({ value: p.name, name: p.name, note: p.note, draw: p.draw as number | undefined })),
  { value: OTHER, name: 'Other machine', note: 'type your own numbers', draw: undefined },
]

/**
 * Find field over the machine list. Focus stays in the field and the arrow keys move the highlighted machine
 * (aria-activedescendant), so typing "3D Printer" never reaches the app's number keys.
 */
export function MachineList({ onPick, onEscape, autoFocus = false }: { onPick: (value: string) => void; onEscape?: () => void; autoFocus?: boolean }) {
  const id = useId()
  const [q, setQ] = useState('')
  const [at, setAt] = useState(0)
  const query = q.trim().toLowerCase()
  const hits = OPTIONS.filter((o) => o.value === OTHER || o.name.toLowerCase().includes(query))
  const cur = Math.min(at, hits.length - 1)
  const list = useRef<HTMLUListElement>(null)

  // keep the highlighted machine in view inside the list only; scrollIntoView would also move the page
  useEffect(() => {
    const ul = list.current
    const li = ul?.children[cur] as HTMLElement | undefined
    if (!ul || !li) return
    if (li.offsetTop < ul.scrollTop) ul.scrollTop = li.offsetTop
    else if (li.offsetTop + li.offsetHeight > ul.scrollTop + ul.clientHeight) ul.scrollTop = li.offsetTop + li.offsetHeight - ul.clientHeight
  }, [cur])

  const key = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (step) { e.preventDefault(); setAt((cur + step + hits.length) % hits.length) }
    else if (e.key === 'Home' && !q) { e.preventDefault(); setAt(0) }
    else if (e.key === 'End' && !q) { e.preventDefault(); setAt(hits.length - 1) }
    else if (e.key === 'Enter') { e.preventDefault(); onPick(hits[cur].value) }
    else if (e.key === 'Escape' && onEscape) { e.preventDefault(); e.stopPropagation(); onEscape() }
  }

  return (
    <div className="energy-pick">
      <label className="find is-block">
        <Icon name="search" />
        <input type="search" role="combobox" aria-expanded="true" aria-controls={`${id}-list`} aria-autocomplete="list"
          aria-activedescendant={`${id}-${cur}`} aria-label="Find a machine" placeholder="Find a machine" autoComplete="off"
          autoFocus={autoFocus} value={q} onChange={(e) => { setQ(e.target.value); setAt(0) }} onKeyDown={key} />
        <button type="button" className="icon quiet" aria-label="Clear" onClick={() => setQ('')}><Icon name="close" /></button>
      </label>
      <ul ref={list} id={`${id}-list`} role="listbox" aria-label="Machines" className="scroll-pane energy-pick-list">
        {hits.map((o, i) => (
          <li key={o.value} id={`${id}-${i}`} role="option" aria-selected={i === cur}
            className={`row${o.value === OTHER ? ' is-other' : ''}`}
            onMouseDown={(e) => e.preventDefault()} onMouseMove={() => i !== cur && setAt(i)} onClick={() => onPick(o.value)}>
            {o.value === OTHER
              ? <span className="swatch is-open" aria-hidden="true" />
              : <span className="swatch" style={{ '--swatch': machineColor(o.name) } as CSSProperties} aria-hidden="true" />}
            <span className="row-main">
              <span className="energy-pick-name">{o.name}</span>
              {o.note && <span className="fine">{o.note}</span>}
            </span>
            {o.draw !== undefined && <span className="row-end fine">uses <b>{o.draw}</b> kJ</span>}
            <span className="row-add" aria-hidden="true"><Icon name="plus" /></span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** "Add a machine": a default button that opens the machine list as a popover. Enter adds, Escape closes, focus comes back. */
export default function AddMachine({ onAdd }: { onAdd: (value: string) => void }) {
  const [open, setOpen] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const shut = () => { setOpen(false); btn.current?.focus() }
  return (
    <div className="energy-addwrap" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false) }}>
      <button ref={btn} type="button" aria-expanded={open} aria-haspopup="listbox" onClick={() => setOpen(!open)}>
        <Icon name="plus" />Add a machine
      </button>
      {open && (
        <div className="energy-pop">
          <MachineList autoFocus onEscape={shut} onPick={(v) => { onAdd(v); shut() }} />
        </div>
      )}
    </div>
  )
}
