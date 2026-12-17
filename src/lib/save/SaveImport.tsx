import { useId, useState, type ChangeEvent } from 'react'
import type { Item } from '../../features/inventory/inventory'
import type { Bay } from '../../features/bay/model'
import { parseSave, SaveError, type ParsedSave } from './parse'
import './save.css'

export const SAVE_FOLDER = '%USERPROFILE%\\AppData\\LocalLow\\Questing Goose Studio\\Probably Stolen'

type Props = {
  onImportInventory?: (items: Item[], mode: 'add' | 'replace') => void
  onImportBay?: (bay: Bay) => void
}

// Reads the save in the browser only: nothing is uploaded or stored here; callers keep what they import.
export function SaveImport({ onImportInventory, onImportBay }: Props) {
  const [save, setSave] = useState<ParsedSave | null>(null)
  const [error, setError] = useState('')
  const [bayIndex, setBayIndex] = useState(0)
  const [done, setDone] = useState('')
  const pathId = useId()

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // let the same file be picked again
    if (!file) return
    setSave(null)
    setError('')
    setDone('')
    setBayIndex(0)
    try {
      setSave(parseSave(await file.text()))
    } catch (err) {
      setError(err instanceof SaveError ? err.message : "This file couldn't be read.")
    }
  }

  const bay = save?.bays[bayIndex]
  return (
    <div className="save-import">
      <label className="save-import-button">
        Import from save file
        <input type="file" accept=".es3" onChange={pick} />
      </label>
      <p className="save-import-hint">
        <span id={pathId}>Saves are in</span>{' '}
        <input readOnly aria-labelledby={pathId} value={SAVE_FOLDER} size={SAVE_FOLDER.length} onFocus={(e) => e.target.select()} />{' '}
        (paste it into File Explorer; then pick a file like save_0.es3). The file never leaves your browser.
      </p>
      {error && (
        <p className="save-import-error" role="alert">
          {error}
        </p>
      )}
      {save && (
        <div className="save-import-preview" aria-live="polite">
          <p>
            Found {save.inventory.length} inventory items and {save.bays.length} machine{' '}
            {save.bays.length === 1 ? 'bay' : 'bays'}.
          </p>
          {onImportInventory && save.inventory.length > 0 && (
            <p className="save-import-row">
              <button type="button" onClick={() => (onImportInventory(save.inventory, 'add'), setDone('Inventory added.'))}>
                Add to inventory
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!confirm('Replace your whole inventory with the items from this save?')) return
                  onImportInventory(save.inventory, 'replace')
                  setDone('Inventory replaced.')
                }}
              >
                Replace inventory
              </button>
            </p>
          )}
          {onImportBay && bay && (
            <p className="save-import-row">
              {save.bays.length > 1 ? (
                <select aria-label="Bay to import" value={bayIndex} onChange={(e) => setBayIndex(Number(e.target.value))}>
                  {save.bays.map((b, i) => (
                    <option key={i} value={i}>
                      {b.name} ({b.w} x {b.h}, {b.items.length} {b.items.length === 1 ? 'item' : 'items'})
                    </option>
                  ))}
                </select>
              ) : (
                <span>
                  {bay.name} ({bay.w} x {bay.h}, {bay.items.length} {bay.items.length === 1 ? 'item' : 'items'})
                </span>
              )}
              <button type="button" onClick={() => (onImportBay(bay), setDone(`${bay.name} loaded.`))}>
                Load this bay
              </button>
            </p>
          )}
          {done && <p className="save-import-done">{done}</p>}
        </div>
      )}
    </div>
  )
}
