import { useState } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { CELL_PRESETS, CHARGE_SOURCES, MACHINE_PRESETS, POWER_SERVICE_NOTE, REACTOR } from './data'
import {
  chargeAfter, EXPLODE_THRESHOLD, netPerNight, nightsUntilEmpty, nightsUntilFull,
  nightsUntilIntegrity, reactorLoss, reactorOutput, STORE_POWER_THRESHOLD, type Machine,
} from './projection'
import './energy.css'

const num = (v: string) => Math.max(0, Number(v) || 0)
const nights = (n: number | null, never: string) => (n === null ? never : `${n} night${n === 1 ? '' : 's'}`)

export default function Energy() {
  const [machines, setMachines] = useLocalStorage<Machine[]>('energy:machines', [])
  const [reactor, setReactor] = useLocalStorage('energy:reactor', {
    integrity: REACTOR.startIntegrity.value,
    baseLoss: REACTOR.baseLossPerNight.value,
    upgrades: 0,
  })
  const [preset, setPreset] = useState('')

  const add = () => {
    const p = MACHINE_PRESETS.find((x) => x.name === preset)
    setMachines([...machines, {
      id: crypto.randomUUID(),
      name: p?.name ?? 'Machine',
      capacity: CELL_PRESETS[0].capacity,
      charge: CELL_PRESETS[0].capacity,
      draw: p?.draw ?? 0,
      received: 0,
    }])
  }
  const update = (id: string, patch: Partial<Machine>) =>
    setMachines(machines.map((m) => (m.id === id ? { ...m, ...patch } : m)))

  const loss = reactorLoss(reactor.baseLoss, reactor.upgrades)
  const storeNights = nightsUntilIntegrity(reactor.integrity, loss, STORE_POWER_THRESHOLD)
  const explodeNights = nightsUntilIntegrity(reactor.integrity, loss, EXPLODE_THRESHOLD)

  return (
    <div className="energy">
      <h2>Energy budget</h2>
      <p className="muted">
        One row per machine battery. "Received" is the kJ it gets each night from PowerBlocs, the reactor, eels or a
        self-charging cell. Charge is capped at the battery's max.
      </p>

      <div className="energy-row">
        <label>
          Preset
          <select value={preset} onChange={(e) => setPreset(e.target.value)}>
            <option value="">Custom machine</option>
            {MACHINE_PRESETS.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name} ({p.draw} kJ{p.note ? `, ${p.note}` : ''})
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={add}>Add machine</button>
      </div>

      {machines.length === 0 ? (
        <p className="muted">No machines yet.</p>
      ) : (
        <div className="energy-wrap">
          <datalist id="energy-capacities">
            {CELL_PRESETS.map((c) => <option key={c.name} value={c.capacity} label={c.name} />)}
          </datalist>
          <table className="energy-table">
            <thead>
              <tr>
                <th scope="col">Machine</th>
                <th scope="col">Max kJ</th>
                <th scope="col">Charge kJ</th>
                <th scope="col">Draw/night</th>
                <th scope="col">Received/night</th>
                <th scope="col">Net/night</th>
                <th scope="col">Tomorrow</th>
                <th scope="col">Runs out in</th>
                <th scope="col"><span className="muted">Remove</span></th>
              </tr>
            </thead>
            <tbody>
              {machines.map((m) => {
                const net = netPerNight(m)
                const empty = nightsUntilEmpty(m)
                const full = nightsUntilFull(m)
                const field = (key: 'capacity' | 'charge' | 'draw' | 'received', label: string) => (
                  <input
                    type="number" min={0} inputMode="decimal" aria-label={`${m.name} ${label}`}
                    list={key === 'capacity' ? 'energy-capacities' : undefined}
                    value={m[key]} onChange={(e) => update(m.id, { [key]: num(e.target.value) })}
                  />
                )
                return (
                  <tr key={m.id}>
                    <td>
                      <input className="energy-name" aria-label="Machine name" value={m.name}
                        onChange={(e) => update(m.id, { name: e.target.value })} />
                    </td>
                    <td>{field('capacity', 'max charge kJ')}</td>
                    <td>
                      {field('charge', 'current charge kJ')}
                      {m.charge > m.capacity && <small> capped to {m.capacity}</small>}
                    </td>
                    <td>{field('draw', 'draw per night kJ')}</td>
                    <td>{field('received', 'received per night kJ')}</td>
                    <td className={net < 0 ? 'energy-neg' : undefined}>{net > 0 ? `+${net}` : net}</td>
                    <td>{chargeAfter(m, 1)}</td>
                    <td>
                      {empty === null ? 'Self-sustaining' : nights(empty, '')}
                      {empty === null && full !== null && full > 0 && <small> (full in {nights(full, '')})</small>}
                    </td>
                    <td>
                      <button type="button" aria-label={`Remove ${m.name}`}
                        onClick={() => setMachines(machines.filter((x) => x.id !== m.id))}>×</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="muted">
            Total net: {machines.reduce((s, m) => s + netPerNight(m), 0)} kJ/night. Order of charging vs. draw within
            a night isn't documented; this applies the net once per night.
          </p>
        </div>
      )}

      <details>
        <summary>Nightly charge sources</summary>
        <ul>
          {CHARGE_SOURCES.map((s) => (
            <li key={s.name}>{s.name}: {s.kj} kJ (<a href={s.source}>source</a>)</li>
          ))}
          <li>{POWER_SERVICE_NOTE.note} (<a href={POWER_SERVICE_NOTE.source}>source</a>)</li>
        </ul>
      </details>

      <section className="energy-panel" aria-labelledby="energy-reactor">
        <h3 id="energy-reactor">Generator (Makeshift Micro Nuclear Reactor)</h3>
        <div className="energy-row">
          <label>
            Integrity
            <input type="number" min={0} value={reactor.integrity}
              onChange={(e) => setReactor({ ...reactor, integrity: num(e.target.value) })} />
          </label>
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
        <dl aria-live="polite">
          <dt>Loss per night</dt><dd>{loss}</dd>
          <dt>Stops powering the store (≤ {STORE_POWER_THRESHOLD})</dt>
          <dd>{storeNights === 0 ? 'Now' : nights(storeNights, 'Never')}</dd>
          <dt>Explodes (0)</dt>
          <dd>{explodeNights === 0 ? 'Now' : nights(explodeNights, 'Never')}</dd>
          <dt>Gives adjacent batteries</dt><dd>{reactorOutput(reactor.upgrades)} kJ/night <small>(unverified tiers)</small></dd>
        </dl>
        <p className="energy-sources">
          Repairs: {REACTOR.repairs.note}. Sources: <a href={REACTOR.storePowerAbove.source}>GameWith</a>,{' '}
          <a href={REACTOR.baseLossPerNight.source}>Prodigy Gamers</a> (18/night base, output tiers),{' '}
          <a href={REACTOR.startIntegrity.source}>T-Pose Gaming</a> (starts at 100).
        </p>
      </section>
    </div>
  )
}
