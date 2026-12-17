import { useState } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { CELL_PRESETS, CHARGE_SOURCES, MACHINE_PRESETS, POWER_SERVICE_NOTE, REACTOR } from './data'
import {
  chargeAfter, EXPLODE_THRESHOLD, reactorLoss, reactorOutput, STORE_POWER_THRESHOLD, type Machine,
} from './projection'
import { generatorText, SOON_NIGHTS, simulate, status, statusText, worstFirst } from './simulate'
import { applyBay, bayTargets, readBay } from './bay'
import './energy.css'

const num = (v: string) => Math.max(0, Number(v) || 0)
const CUSTOM = '__custom'
const DEFAULT_CELL = CELL_PRESETS[0].capacity
const drawFor = (name: string) => MACHINE_PRESETS.find((p) => p.name.toLowerCase() === name.toLowerCase())?.draw ?? 0

export default function Energy() {
  const [machines, setMachines] = useLocalStorage<Machine[]>('energy:machines', [])
  const [reactor, setReactor] = useLocalStorage('energy:reactor', {
    integrity: REACTOR.startIntegrity.value,
    baseLoss: REACTOR.baseLossPerNight.value,
    upgrades: 0,
  })
  const [nights, setNights] = useState(0) // how many simulated nights are shown
  const [undo, setUndo] = useState<{ label: string; machines: Machine[] } | null>(null)

  const bayItems = readBay(localStorage.getItem('bay:layout'))
  const loss = reactorLoss(reactor.baseLoss, reactor.upgrades)

  const add = (value: string) => {
    if (!value) return
    const p = MACHINE_PRESETS.find((x) => x.name === value)
    setMachines([...machines, {
      id: crypto.randomUUID(), name: p?.name ?? 'Custom machine',
      capacity: DEFAULT_CELL, charge: DEFAULT_CELL, draw: p?.draw ?? 0, received: 0,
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
    setUndo({ label: 'Filled in kJ from your bay.', machines })
    setMachines(applyBay(machines, bayTargets(bayItems), drawFor, DEFAULT_CELL))
  }

  const sorted = worstFirst(machines)
  const sim = simulate(sorted, reactor.integrity, loss, nights)

  return (
    <div className="energy">
      <h2>Energy</h2>
      <p className="muted">Add the machines in your store to see which batteries make it through the night.</p>

      <div className="energy-row">
        <select className="energy-add" aria-label="Add a machine" value="" onChange={(e) => add(e.target.value)}>
          <option value="">+ Add a machine…</option>
          {MACHINE_PRESETS.map((p) => (
            <option key={p.name} value={p.name}>{p.name} (uses {p.draw} kJ{p.note ? `, ${p.note}` : ''})</option>
          ))}
          <option value={CUSTOM}>Other machine (type your own numbers)</option>
        </select>
        {bayItems && (
          <button type="button" onClick={fillFromBay} title="Each PowerBloc touching a machine in your bay gives it 2 kJ a night">
            Use kJ from my bay
          </button>
        )}
        {/* inline so it doesn't push the table down under the pointer */}
        <span className="energy-undo" role="status">
          {undo && <>
            {undo.label}{' '}
            <button type="button" onClick={() => { setMachines(undo.machines); setUndo(null) }}>Undo</button>
          </>}
        </span>
      </div>

      {machines.length === 0 ? (
        <p className="muted">Pick a machine above to start. Batteries start full at {DEFAULT_CELL} kJ (a basic Energy Cell).</p>
      ) : (
        <section aria-labelledby="energy-tonight">
          <h3 id="energy-tonight">Tonight</h3>
          <div className="energy-wrap">
            <datalist id="energy-capacities">
              {CELL_PRESETS.map((c) => <option key={c.name} value={c.capacity} label={c.name} />)}
            </datalist>
            <table className="energy-table">
              <thead>
                <tr>
                  <th scope="col">Machine</th>
                  <th scope="col">Charge now</th>
                  <th scope="col">Battery max</th>
                  <th scope="col">Uses / night</th>
                  <th scope="col">Gets / night</th>
                  <th scope="col">By morning</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="energy-sr">Remove</span></th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((m) => {
                  const s = status(m)
                  const field = (key: 'capacity' | 'charge' | 'draw' | 'received', label: string) => (
                    <input
                      type="number" min={0} inputMode="decimal" aria-label={`${m.name} ${label}`}
                      list={key === 'capacity' ? 'energy-capacities' : undefined}
                      value={m[key]} onChange={(e) => update(m.id, { [key]: num(e.target.value) })}
                    />
                  )
                  return (
                    <tr key={m.id}>
                      <th scope="row">
                        <input className="energy-name" aria-label="Machine name" value={m.name}
                          onChange={(e) => update(m.id, { name: e.target.value })} />
                      </th>
                      <td>{field('charge', 'charge now, kJ')}</td>
                      <td>{field('capacity', 'battery max, kJ')}</td>
                      <td>{field('draw', 'uses per night, kJ')}</td>
                      <td>{field('received', 'gets per night, kJ')}</td>
                      <td>{chargeAfter(m, 1)} kJ</td>
                      <td className={`energy-status energy-${s.kind}`}>{statusText(s)}</td>
                      <td>
                        <button type="button" className="energy-x" aria-label={`Remove ${m.name}`} onClick={() => remove(m)}>×</button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="energy-panel energy-gen" aria-labelledby="energy-gen">
        <h3 id="energy-gen">Generator</h3>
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

      {machines.length > 0 && (
        <section aria-labelledby="energy-sim">
          <h3 id="energy-sim">Night by night</h3>
          <div className="energy-row">
            <button type="button" className="energy-primary" onClick={() => setNights(nights + 1)}>Next night</button>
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
                        <td key={m.id} className={n.charges[m.id] === 0 ? 'energy-tonight' : undefined}>
                          {n.charges[m.id]}{n.dry.includes(m.id) && ' (runs dry)'}
                        </td>
                      ))}
                      <td className={n.integrity <= STORE_POWER_THRESHOLD ? 'energy-tonight' : undefined}>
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

      <details className="energy-more">
        <summary>More options</summary>
        <h4>Generator tuning</h4>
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
          Sources: <a href={REACTOR.storePowerAbove.source}>GameWith</a>,{' '}
          <a href={REACTOR.baseLossPerNight.source}>Prodigy Gamers</a> (18/night base, output tiers),{' '}
          <a href={REACTOR.startIntegrity.source}>T-Pose Gaming</a> (starts at 100).
        </p>
        <h4>Where nightly kJ comes from</h4>
        <ul>
          {CHARGE_SOURCES.map((s) => (
            <li key={s.name}>{s.name}: {s.kj} kJ (<a href={s.source}>source</a>)</li>
          ))}
          <li>{POWER_SERVICE_NOTE.note} (<a href={POWER_SERVICE_NOTE.source}>source</a>)</li>
        </ul>
        <p className="energy-sources">
          The game doesn't say whether charging or use happens first in a night; this applies the difference once per
          night and keeps each battery between 0 and its max. Machine draws: {' '}
          {[...new Set(MACHINE_PRESETS.map((p) => p.source))].map((s, i) => (
            <span key={s}>{i > 0 && ', '}<a href={s}>{new URL(s).hostname}</a></span>
          ))}.
        </p>
      </details>
    </div>
  )
}
