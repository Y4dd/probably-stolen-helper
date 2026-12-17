import { useEffect, useState } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { CELL_PRESETS, CHARGE_SOURCES, MACHINE_PRESETS, POWER_SERVICE_NOTE, REACTOR } from './data'
import {
  chargeAfter, EXPLODE_THRESHOLD, reactorLoss, reactorOutput, STORE_POWER_THRESHOLD, type Machine,
} from './projection'
import { generatorText, severity, SOON_NIGHTS, simulate, status, statusText, verdict, worstFirst } from './simulate'
import { applyBay, bayTargets, KJ_PER_BLOC, readBay } from './bay'
import './energy.css'

const num = (v: string) => Math.max(0, Number(v) || 0)
const CUSTOM = '__custom'
// Warning sticker per severity: filled = happens tonight, outlined = heads-up.
const STICKER = { tonight: 'sticker tone-danger is-filled', soon: 'sticker tone-danger', unknown: 'sticker tone-info', ok: 'sticker tone-ok' } as const
const DEFAULT_CELL = CELL_PRESETS[0].capacity

export default function Energy() {
  const [machines, setMachines] = useLocalStorage<Machine[]>('energy:machines', [])
  const [reactor, setReactor] = useLocalStorage('energy:reactor', {
    integrity: REACTOR.startIntegrity.value,
    baseLoss: REACTOR.baseLossPerNight.value,
    upgrades: 0,
  })
  const [nights, setNights] = useState(0) // how many simulated nights are shown
  const [undo, setUndo] = useState<{ label: string; machines: Machine[] | null } | null>(null)
  // Row order frozen while editing so rows don't jump (and lose focus) as numbers change; null = not editing.
  const [frozen, setFrozen] = useState<string[] | null>(null)
  const editing = frozen !== null
  const setEditing = (on: boolean) => setFrozen(on ? worstFirst(machines).map((m) => m.id) : null)
  const [focusDraw, setFocusDraw] = useState<{ id: string } | null>(null) // new object per click so the effect re-runs

  useEffect(() => {
    if (focusDraw) document.getElementById(`energy-draw-${focusDraw.id}`)?.focus()
  }, [focusDraw])

  const bayItems = readBay(localStorage.getItem('bay:layout'))
  const loss = reactorLoss(reactor.baseLoss, reactor.upgrades)

  const add = (value: string) => {
    if (!value) return
    const p = MACHINE_PRESETS.find((x) => x.name === value)
    setMachines([...machines, {
      id: crypto.randomUUID(), name: p?.name ?? 'Custom machine',
      capacity: DEFAULT_CELL, charge: DEFAULT_CELL, draw: p?.draw ?? null, received: 0,
    }])
  }
  const update = (id: string, patch: Partial<Machine>) =>
    setMachines(machines.map((m) => (m.id === id ? { ...m, ...patch } : m)))
  const remove = (m: Machine) => {
    setUndo({ label: `Removed ${m.name}.`, machines })
    setMachines(machines.filter((x) => x.id !== m.id))
  }
  const fillFromBay = () => {
    if (!bayItems) return
    setUndo({ label: 'Filled in from your Machine Bay.', machines })
    setMachines(applyBay(machines, bayTargets(bayItems), DEFAULT_CELL))
  }
  const setDraw = (m: Machine) => {
    if (!editing) setEditing(true)
    setFocusDraw({ id: m.id })
  }

  const at = (m: Machine) => { const i = frozen?.indexOf(m.id) ?? -1; return i < 0 ? Infinity : i }
  const sorted = frozen ? [...machines].sort((a, b) => at(a) - at(b)) : worstFirst(machines)
  const sim = simulate(sorted, reactor.integrity, loss, nights)
  const v = verdict(sorted)
  const empty = machines.length === 0

  const addSelect = (
    <select className="energy-add" aria-label="Add a machine" value="" onChange={(e) => add(e.target.value)}>
      <option value="">+ Add a machine…</option>
      {MACHINE_PRESETS.map((p) => (
        <option key={p.name} value={p.name}>{p.name} (uses {p.draw} kJ{p.note ? `, ${p.note}` : ''})</option>
      ))}
      <option value={CUSTOM}>Other machine (type your own numbers)</option>
    </select>
  )
  const bayButton = bayItems && (
    <span className="energy-bay">
      <button type="button" className={empty ? 'energy-primary' : undefined} onClick={fillFromBay}
        aria-describedby="energy-bay-help">
        {empty ? 'Use my Machine Bay' : 'Update from my Machine Bay'}
      </button>
      <small id="energy-bay-help">
        Adds each powered machine in your bay, with {KJ_PER_BLOC} kJ a night per PowerBloc touching it.
      </small>
    </span>
  )
  const undoStatus = (
    // inline so it doesn't push the table down under the pointer
    <span className="energy-undo" role="status">
      {undo && <>
        {undo.label}{' '}
        {undo.machines && <button type="button" onClick={() => { setMachines(undo.machines ?? machines); setUndo(null) }}>Undo</button>}
      </>}
    </span>
  )

  return (
    <div className="energy">
      <h2>Will my batteries last the night?</h2>
      <p className="energy-intro">Batteries start full at {DEFAULT_CELL} kJ (a basic Energy Cell).</p>

      {v && <p className={`energy-verdict is-${v.severity}`} role="status">{v.text}</p>}

      {empty ? (
        <section className="energy-start" aria-label="Get started">
          {bayButton}
          <div className="energy-row">
            {bayItems ? <span className="energy-or">or add machines one by one</span> : null}
            {addSelect}
          </div>
          {!bayItems && (
            <p className="energy-hint">
              Laid out your <a href="#bay">Machine Bay</a>? It can fill this in for you.
            </p>
          )}
          {undoStatus}
        </section>
      ) : (
        <section aria-labelledby="energy-machines">
          <h3 id="energy-machines">Machines</h3>
          <div className="energy-row">
            {addSelect}
            {bayButton}
            <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)}>Edit numbers</button>
            {undoStatus}
          </div>
          <datalist id="energy-capacities">
            {CELL_PRESETS.map((c) => <option key={c.name} value={c.capacity} label={c.name} />)}
          </datalist>
          <table className="energy-table energy-list">
            <thead>
              <tr>
                <th scope="col">Status</th>
                <th scope="col">Machine</th>
                <th scope="col">By morning</th>
                <th scope="col"><span className="energy-sr">Remove</span></th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((m) => {
                const s = status(m)
                const field = (key: 'capacity' | 'charge' | 'received', label: string) => (
                  <label>
                    {label}
                    <input type="number" min={0} inputMode="decimal" value={m[key]}
                      list={key === 'capacity' ? 'energy-capacities' : undefined}
                      onChange={(e) => update(m.id, { [key]: num(e.target.value) })} />
                  </label>
                )
                return [
                  <tr key={m.id}>
                    <td className={`energy-status is-${severity(s)}`}><span className={STICKER[severity(s)]}>{statusText(s)}</span></td>
                    <th scope="row">
                      <span className="energy-name">{m.name}</span>
                      {m.draw === null ? (
                        <small className="energy-detail">
                          {!editing && (
                            <button type="button" className="energy-link" onClick={() => setDraw(m)}
                              aria-label={`Draw unknown: set it for ${m.name}`}>
                              Draw unknown: set it
                            </button>
                          )}{' '}
                          gets {m.received} kJ a night
                        </small>
                      ) : (
                        <small className="energy-detail">
                          {m.charge} of {m.capacity} kJ, uses {m.draw}, gets {m.received} a night
                        </small>
                      )}
                    </th>
                    <td>{m.draw === null ? '?' : `${chargeAfter(m, 1)} kJ`}</td>
                    <td>
                      <button type="button" className="energy-x" aria-label={`Remove ${m.name}`} onClick={() => remove(m)}>×</button>
                    </td>
                  </tr>,
                  editing && (
                    <tr key={`${m.id}-edit`} className="energy-edit">
                      <td colSpan={4}>
                        <fieldset>
                          <legend className="energy-sr">{m.name} numbers</legend>
                          <label>
                            Name
                            <input value={m.name} onChange={(e) => update(m.id, { name: e.target.value })} />
                          </label>
                          {field('charge', 'Charge now, kJ')}
                          {field('capacity', 'Battery max, kJ')}
                          <label>
                            Uses a night, kJ
                            <input id={`energy-draw-${m.id}`} type="number" min={0} inputMode="decimal"
                              placeholder="unknown" value={m.draw ?? ''}
                              onChange={(e) => update(m.id, { draw: e.target.value === '' ? null : num(e.target.value) })} />
                          </label>
                          {field('received', 'Gets a night, kJ')}
                        </fieldset>
                      </td>
                    </tr>
                  ),
                ]
              })}
            </tbody>
          </table>
        </section>
      )}

      {!empty && (
        <section aria-labelledby="energy-sim">
          <h3 id="energy-sim">Night by night</h3>
          <div className="energy-row">
            <button type="button" onClick={() => setNights(nights + 1)}>Next night</button>
            {nights < SOON_NIGHTS && (
              <button type="button" onClick={() => setNights(SOON_NIGHTS)}>Show {SOON_NIGHTS} nights</button>
            )}
            {nights > 0 && <button type="button" onClick={() => setNights(0)}>Start over</button>}
          </div>
          {nights > 0 && (
            <div className="energy-wrap">
              <table className="energy-table energy-sim" aria-live="polite">
                <caption className="energy-sr">Battery charge each morning, kJ</caption>
                <thead>
                  <tr>
                    <th scope="col">Morning after night</th>
                    {sorted.map((m) => <th scope="col" key={m.id}>{m.name}</th>)}
                    <th scope="col">Generator</th>
                  </tr>
                </thead>
                <tbody>
                  {sim.map((n) => (
                    <tr key={n.night}>
                      <th scope="row">{n.night}</th>
                      {sorted.map((m) => (
                        m.draw === null ? <td key={m.id}>?</td> : (
                          <td key={m.id} className={n.charges[m.id] === 0 ? 'is-tonight' : undefined}>
                            {n.charges[m.id]}{n.dry.includes(m.id) && ' (runs dry)'}
                          </td>
                        )
                      ))}
                      <td className={n.integrity <= STORE_POWER_THRESHOLD ? 'is-tonight' : undefined}>
                        {n.integrity}
                        {n.integrity <= EXPLODE_THRESHOLD ? ' (exploded)' : n.integrity <= STORE_POWER_THRESHOLD ? ' (store unpowered)' : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <section className="energy-panel energy-gen" aria-labelledby="energy-gen">
        <h3 id="energy-gen">Store generator</h3>
        <p className="energy-hint">Powers the whole store, not single machines, while integrity is above {STORE_POWER_THRESHOLD}.</p>
        <label>
          Integrity{' '}
          <input type="number" min={0} value={reactor.integrity}
            onChange={(e) => setReactor({ ...reactor, integrity: num(e.target.value) })} />
        </label>
        <p aria-live="polite">
          Stops powering the store <strong>{generatorText(reactor.integrity, loss, STORE_POWER_THRESHOLD)}</strong>.
          Explodes <strong>{generatorText(reactor.integrity, loss, EXPLODE_THRESHOLD)}</strong>.
          <small> Loses {loss} a night.</small>
        </p>
      </section>

      <details className="energy-more">
        <summary>Generator settings</summary>
        <div className="energy-row">
          <label>
            Base loss per night
            <input type="number" min={0} value={reactor.baseLoss}
              onChange={(e) => setReactor({ ...reactor, baseLoss: num(e.target.value) })} />
          </label>
          <label>
            Electronic Parts upgrades
            <input type="number" min={0} max={REACTOR.maxUpgrades.value} value={reactor.upgrades}
              onChange={(e) => setReactor({ ...reactor, upgrades: Math.min(REACTOR.maxUpgrades.value, num(e.target.value)) })} />
          </label>
        </div>
        <p className="energy-sources">
          Gives adjacent batteries {reactorOutput(reactor.upgrades)} kJ/night (unverified tiers). Repairs: {REACTOR.repairs.note}.
        </p>
      </details>

      <details className="energy-more">
        <summary>How this works / sources</summary>
        <p className="energy-sources">
          The game doesn't say whether charging or use happens first in a night; this applies the difference once per
          night and keeps each battery between 0 and its max. Machines whose draw isn't known (or varies, like the
          Bottle Printer) show "Needs draw" until you set it.
        </p>
        <h4>Where nightly kJ comes from</h4>
        <ul>
          {CHARGE_SOURCES.map((s) => (
            <li key={s.name}>{s.name}: {s.kj} kJ (<a href={s.source}>source</a>)</li>
          ))}
          <li>{POWER_SERVICE_NOTE.note} (<a href={POWER_SERVICE_NOTE.source}>source</a>)</li>
        </ul>
        <p className="energy-sources">
          Machine draws:{' '}
          {[...new Set(MACHINE_PRESETS.map((p) => p.source))].map((s, i) => (
            <span key={s}>{i > 0 && ', '}<a href={s}>{new URL(s).hostname}</a></span>
          ))}.
          Generator: <a href={REACTOR.storePowerAbove.source}>GameWith</a>,{' '}
          <a href={REACTOR.baseLossPerNight.source}>Prodigy Gamers</a> (18/night base, output tiers),{' '}
          <a href={REACTOR.startIntegrity.source}>T-Pose Gaming</a> (starts at 100).
        </p>
      </details>
    </div>
  )
}
