import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'
import { STORE_KEY } from '../../features/bay/model'
import { parseSave, SaveError, type ParsedSave } from './parse'
import { INVENTORY_KEY, MODULES_KEY, SAVE_FOLDER, SHOP_KEY, SPARES_KEY, toShop, nextBayStore, nextInventory, nextModules, readSaveRecord, SAVE_KEY, IMPORT_VERSION, staleImport, toPieces, undo, write, type SaveRecord, type Snapshot } from './apply'
import { OPEN_EVENT } from './open'
import { ENERGY_KEY, energyFromBay } from './energyFill'
import { ago } from '../../features/tonight/summary'
import { statTag } from '../../features/modules/helpers'
import { statsNow } from '../../features/modules/shopPlan'
import { Icon } from '../Icon'
import './save.css'


const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

// One "Load my save" control for the whole app: the save status at the foot of the side panel, and the dialog it opens.
// Parses once, then writes to the tabs' own keys; onChange lets the shell remount the current tab so it reads the new values.
export function SaveLoader({ onChange }: { onChange: () => void }) {
  const [save, setSave] = useState<{ file: string; data: ParsedSave } | null>(null)
  const [error, setError] = useState('')
  const [machineIndex, setMachineIndex] = useState(0)
  const [done, setDone] = useState<{ text: string; snap: Snapshot | null } | null>(null)
  const [copied, setCopied] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const chooseRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const pathId = useId()

  // A modal dialog: loading a save rewrites several tools at once, so it gets the player's whole attention.
  // The browser handles Escape, the focus trap, and returning focus to whatever opened it (panel button or a page's own).
  const show = () => {
    const d = dialogRef.current
    if (!d || d.open) return
    d.showModal()
    chooseRef.current?.focus()
  }
  useEffect(() => {
    window.addEventListener(OPEN_EVENT, show)
    return () => window.removeEventListener(OPEN_EVENT, show)
  }, [])

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // let the same file be picked again
    if (!file) return
    setSave(null)
    setError('')
    setDone(null)
    setMachineIndex(0)
    try {
      setSave({ file: file.name, data: parseSave(await file.text()) })
    } catch (err) {
      setError(err instanceof SaveError ? err.message : "This file couldn't be read.")
    }
  }

  function apply(values: Record<string, unknown>, text: string) {
    if (!save) return
    const record: SaveRecord = { fileName: save.file, at: Date.now(), items: save.data.inventory.length, bays: save.data.bays.length, v: IMPORT_VERSION }
    try {
      setDone({ text, snap: write(localStorage, { ...values, [SAVE_KEY]: record }) })
    } catch {
      setDone({ text: "Couldn't save to this browser (storage full or blocked). Nothing was changed.", snap: null })
    }
    onChange()
  }

  const get = (key: string) => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  }

  function addInventory(mode: 'add' | 'replace') {
    if (!save) return
    if (mode === 'replace' && !confirm('Replace your whole inventory with the items from this save?')) return
    const items = nextInventory(get(INVENTORY_KEY), save.data.inventory, mode)
    const n = plural(save.data.inventory.length, 'item')
    apply({ [INVENTORY_KEY]: items }, mode === 'add' ? `Added ${n} to your inventory.` : `Replaced your inventory with ${n}.`)
  }

  function loadBay() {
    const bays = save?.data.bays ?? []
    if (!bays.length) return
    const store = nextBayStore(bays, save?.data.floor, save?.data.fixed)
    // the same bay fills Energy's Power monitor, so Tonight can answer without a trip to Energy; one Undo reverts both
    const machines = energyFromBay(get(ENERGY_KEY), store)
    apply(
      { [STORE_KEY]: store, ...(machines ? { [ENERGY_KEY]: machines } : {}) },
      `Loaded ${bays.length > 1 ? `${bays.length} bays` : bays[0].name} into Machine Bay, replacing the bays you had${save?.data.floor.length ? `, with ${plural(save.data.floor.length, 'part')} on your shop floor for auto-arrange` : ''}${machines ? `, and added ${bays.length > 1 ? 'their' : 'its'} powered machines to Energy` : ''}.`,
    )
  }

  function loadModules() {
    const m = machines[machineIndex]
    if (!save || !m) return
    let prev: unknown = null
    try {
      prev = JSON.parse(get('modules:stages') ?? 'null')
    } catch {
      // broken value: start over
    }
    const stages = { ...(prev && typeof prev === 'object' ? prev : {}), [m.machineId]: m.stage }
    apply(
      { [MODULES_KEY]: nextModules(get(MODULES_KEY), m), [SPARES_KEY]: toPieces(save.data.spareModules), [SHOP_KEY]: toShop(save.data.machines, save.data.spareModules), 'modules:machine': m.machineId, 'modules:stages': stages, 'modules:view': save.data.spareModules.length > 0 ? 'shop' : 'one' },
      `Loaded the modules in your ${m.name} into Modules, replacing that machine's list.`,
    )
  }

  // The one obvious step: everything the save holds, in one write, so one Undo puts it all back.
  function loadAll() {
    if (!save) return
    const d = save.data
    const prevInv = get(INVENTORY_KEY)
    if (prevInv && prevInv !== '[]' && !confirm('Replace your inventory, Machine Bay and module plan with what is in this save?')) return
    const store = d.bays.length ? nextBayStore(d.bays, d.floor, d.fixed) : null
    const energy = store && energyFromBay(get(ENERGY_KEY), store)
    apply(
      {
        [INVENTORY_KEY]: nextInventory(prevInv, d.inventory, 'replace'),
        ...(store && { [STORE_KEY]: store }),
        ...(energy && { [ENERGY_KEY]: energy }),
        ...(d.machines.length && { [SHOP_KEY]: toShop(d.machines, d.spareModules), 'modules:view': 'shop' }),
      },
      `Loaded ${plural(d.inventory.length, 'item')}${store ? `, ${plural(d.bays.length, 'bay')}` : ''}${d.machines.length ? ` and the modules of ${plural(d.machines.length, 'machine')}` : ''} from ${save.file}.`,
    )
  }

  function loadShop() {
    if (!save) return
    apply({ [SHOP_KEY]: toShop(save.data.machines, save.data.spareModules), 'modules:view': 'shop' }, 'Loaded every machine and spare module into Modules. It opens on the Whole shop view to share them out.')
  }

  function revert() {
    if (!done?.snap) return
    const ok = undo(localStorage, done.snap)
    setDone({ text: ok ? 'Undone.' : "Can't undo: that data was changed since.", snap: null })
    if (ok) onChange()
  }

  async function copyPath() {
    try {
      await navigator.clipboard.writeText(SAVE_FOLDER)
      setCopied(true)
    } catch {
      document.getElementById(pathId)?.focus() // clipboard blocked: select it so the player can copy by hand
    }
  }

  // once a save is in, the header says what it does now (same words as Tonight's footer)
  const loaded = readSaveRecord(get(SAVE_KEY))
  const label = loaded ? 'Load a newer save' : 'Load my save'
  const data = save?.data
  const machines = (data?.machines ?? []).filter((m): m is typeof m & { machineId: string } => !!m.machineId)
  const bays = data?.bays ?? []
  const bayLabel = (b: (typeof bays)[number]) => `${b.name} (${b.w} x ${b.h}, ${plural(b.items.length, 'item')})`
  const close = () => dialogRef.current?.close()
  return (
    <>
      {/* app chrome, not the page's first step: one quiet row, so a page's own "Load my save" is the loud one */}
      <div className="save-status">
        <button type="button" className="save-loader-toggle" aria-haspopup="dialog" title={label} onClick={show}>
          <Icon name="save" />
          <span className="save-loader-label">
            <b>{label}</b>
            <span className="save-status-file">{staleImport(loaded) ? 'Load it again: the helper reads more from it now' : loaded ? `${loaded.fileName}, loaded ${ago(loaded.at, Date.now())}` : 'No save loaded yet'}</span>
          </span>
        </button>
      </div>
      <dialog
        ref={dialogRef}
        className="save-loader win"
        aria-labelledby={titleId}
        onClick={(e) => { if (e.target === e.currentTarget) close() /* a click on the backdrop */ }}
      >
        <div className="win-title">
          <span id={titleId} className="save-loader-title">{label}</span>
          <button type="button" className="save-loader-close" onClick={close}>Close</button>
        </div>
        <div className="win-body">
        <p className="save-loader-row">
          <button ref={chooseRef} type="button" className={data ? undefined : 'primary'} onClick={() => fileRef.current?.click()}>
            Choose save file
          </button>
          <input ref={fileRef} type="file" accept=".es3" hidden onChange={pick} />
          <span className="muted">A file like save_0.es3. It's read in your browser and never uploaded.</span>
        </p>
        {loaded && !data && (
          <p className="muted">
            Last loaded: <b>{loaded.fileName}</b>, {new Date(loaded.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}.
          </p>
        )}
        <details className="fold save-loader-where" onToggle={() => setCopied(false)}>
          <summary>Where's my save?</summary>
          <p>Paste this folder into File Explorer's address bar, then pick a file like save_0.es3:</p>
          <p className="save-loader-row">
            <input id={pathId} className="save-loader-path" readOnly aria-label="Save folder" value={SAVE_FOLDER} onFocus={(e) => e.target.select()} />
            <button type="button" onClick={copyPath}>Copy</button>
            <span role="status">{copied ? 'Copied.' : ''}</span>
          </p>
        </details>

        {error && <p className="save-loader-error" role="alert">{error}</p>}

        {data && (
          <div className="save-loader-found">
            <p>
              Found {plural(data.inventory.length, 'item')}, {plural(data.bays.length, 'machine bay')} and {plural(machines.length, 'machine')} with modules in {save.file}.
            </p>
            <p className="save-loader-row">
              <button type="button" className="primary" onClick={loadAll}>Load everything</button>
              <span className="muted">Inventory, Machine Bay, Energy and modules.</span>
            </p>
            <details className="fold">
            <summary>Load only part of it</summary>
            {data.inventory.length > 0 && (
              <p className="save-loader-row">
                <button type="button" onClick={() => addInventory('add')}>Add to inventory</button>
                <button type="button" onClick={() => addInventory('replace')}>Replace inventory</button>
              </p>
            )}
            {bays.length > 0 && (
              <p className="save-loader-row">
                <span>{bays.map(bayLabel).join(', ')}</span>
                <button type="button" onClick={loadBay}>{bays.length > 1 ? 'Load every bay' : 'Load this bay'}</button>
              </p>
            )}
            {machines.length > 0 && (
              <p className="save-loader-row">
                <select aria-label="Machine whose modules to load" value={machineIndex} onChange={(e) => setMachineIndex(Number(e.target.value))}>
                  {toShop(machines, []).machines.map((m, i) => <option key={i} value={i}>{[m.name, statTag(statsNow(m))].filter(Boolean).join(' ')} ({plural(m.pieces.length, 'module')})</option>)}
                </select>
                <button type="button" onClick={loadModules}>Load its modules</button>
                <button type="button" onClick={loadShop}>Load every machine's modules</button>
              </p>
            )}
            </details>
          </div>
        )}
        <p className="save-loader-row" role="status">
          {done && <>
            {done.text}
            {done.snap && <button type="button" onClick={revert}>Undo</button>}
          </>}
        </p>
        </div>
      </dialog>
    </>
  )
}
