import { useEffect, useState, type CSSProperties } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { CELL_PRESETS, CHARGE_SOURCES, MACHINE_PRESETS, POWER_SERVICE_NOTE, REACTOR } from './data'
import {
  chargeAfter, EXPLODE_THRESHOLD, reactorLoss, reactorOutput, STORE_POWER_THRESHOLD, type Machine,
} from './projection'
import { generatorText, severity, SOON_NIGHTS, simulate, status, statusText, verdict, worstFirst, type Severity } from './simulate'
import { applyBay, bayDraw, bayTargets, KJ_PER_BLOC, readBay } from './bay'
import { generatorSeverity, nightsFigure, PIPS, pips, sameMachines } from './meter'
import './energy.css'

const num = (v: string) => Math.max(0, Number(v) || 0)
const CUSTOM = '__custom'
// Warning sticker per severity: filled = happens tonight, outlined = heads-up.
const STICKER = { tonight: 'sticker tone-danger is-filled', soon: 'sticker tone-warn', unknown: 'sticker tone-info', ok: 'sticker tone-ok' } as const
const TONE: Record<Severity, string> = { tonight: 'var(--danger)', soon: 'var(--warn)', unknown: 'var(--info)', ok: 'var(--ok)' }
const DEFAULT_CELL = CELL_PRESETS[0].capacity
const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many)

/** Battery pips like the game's: solid = left by morning, faded = used up tonight. */
function Battery({ m }: { m: Machine }) {
  const p = pips(m)
  return (
    <span className="energy-battery" aria-hidden="true">
      {Array.from({ length: PIPS }, (_, i) => <i key={i} className={i < p.morning ? 'on' : i < p.now ? 'used' : ''} />)}
    </span>
  )
}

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
    const next = applyBay(machines, bayTargets(bayItems), DEFAULT_CELL)
    // applyBay gives fresh objects, so compare contents to tell the player when nothing changed
    if (sameMachines(next, machines)) {
      const powered = bayTargets(bayItems).some((t) => bayDraw(t) !== 'skip')
      return setUndo({ label: powered ? 'Already matches your Machine Bay.' : 'No powered machines found in your Machine Bay.', machines: null })
    }
    setUndo({ label: 'Filled in from your Machine Bay.', machines })
    setMachines(next)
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
  const count = (k: Severity) => sorted.filter((m) => severity(status(m)) === k).length
  const dryTonight = count('tonight')
  const genSev = generatorSeverity(reactor.integrity, loss, STORE_POWER_THRESHOLD)
  const genMax = REACTOR.startIntegrity.value

  const addSelect = (
    <select className="energy-add" aria-label="Add a machine" value="" onChange={(e) => add(e.target.value)}>
      <option value="">+ Add a machine…</option>
      {MACHINE_PRESETS.map((p) => (
        <option key={p.name} value={p.name}>{p.name} (uses {p.draw} kJ{p.note ? `, ${p.note}` : ''})</option>
      ))}
      <option value={CUSTOM}>Other machine (type your own numbers)</option>
    </select>
  )
  const bayHelp = <>Adds each powered machine in your bay, with {KJ_PER_BLOC} kJ a night per PowerBloc touching it.</>
  const undoStatus = (
    // inline so it doesn't push the list down under the pointer
    <span className="energy-undo" role="status">
      {undo && <>
        {undo.label}{' '}
        {undo.machines && <button type="button" onClick={() => { setMachines(undo.machines ?? machines); setUndo(null) }}>Undo</button>}
      </>}
    </span>
  )

  return (
    <div className="energy">
      <h2 className="visually-hidden">Energy</h2>

      {/* The answer first: tinted by the worst thing that happens. */}
      <section className={`energy-verdict is-${v?.severity ?? 'empty'}`} aria-labelledby="energy-q">
        <div className="energy-lamp" aria-hidden="true">
          {v && v.severity !== 'unknown'
            ? <><span className="big-num">{dryTonight}</span><small>dry tonight</small></>
            : <span className="big-num">?</span>}
        </div>
        <div className="energy-answer">
          <p id="energy-q" className="energy-q">Will my batteries last the night?</p>
          <p className="energy-a" role="status">{v ? v.text : 'Add your machines to find out.'}</p>
          {v && (
            <p className="energy-tally">
              {dryTonight > 0 && <span className={STICKER.tonight}>{dryTonight} tonight</span>}
              {count('soon') > 0 && <span className={STICKER.soon}>{count('soon')} this week</span>}
              {count('unknown') > 0 && <span className={STICKER.unknown}>{count('unknown')} need draw</span>}
              {count('ok') > 0 && <span className={STICKER.ok}>{count('ok')} fine</span>}
              {genSev !== 'ok' && <span className={STICKER[genSev]}>Store power off {generatorText(reactor.integrity, loss, STORE_POWER_THRESHOLD)}</span>}
            </p>
          )}
        </div>
      </section>

      <div className="energy-grid">
        <section className="win energy-monitor" aria-labelledby="energy-machines">
          <h3 className="win-title" id="energy-machines">
            <span>Power monitor</span>
            {!empty && <span className="win-meta">{machines.length} {plural(machines.length, 'machine')}, worst first</span>}
          </h3>
          {empty ? (
            <div className="win-body energy-start">
              <p className="energy-start-lead">No machines yet.</p>
              {bayItems ? (
                <>
                  <button type="button" className="primary energy-big" onClick={fillFromBay} aria-describedby="energy-bay-help">
                    Use my Machine Bay
                  </button>
                  <small id="energy-bay-help">{bayHelp}</small>
                </>
              ) : (
                <>
                  <a className="energy-big energy-cta" href="#bay">Lay out my Machine Bay</a>
                  <small>Your bay fills this in for you: every powered machine and the kJ its PowerBlocs give.</small>
                </>
              )}
              <div className="energy-or">
                <span>or add machines one by one</span>
                {addSelect}
              </div>
              <small>Batteries start full at {DEFAULT_CELL} kJ (a basic Energy Cell).</small>
              {undoStatus}
            </div>
          ) : (
            <div className="win-body">
              <div className="energy-tools">
                {addSelect}
                {bayItems && (
                  <button type="button" onClick={fillFromBay} aria-describedby="energy-bay-help">Update from my Machine Bay</button>
                )}
                {bayItems && (
                  <span id="energy-bay-help" className="visually-hidden">{bayHelp}</span>
                )}
                <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)}>Edit numbers</button>
                {undoStatus}
              </div>
              <datalist id="energy-capacities">
                {CELL_PRESETS.map((c) => <option key={c.name} value={c.capacity} label={c.name} />)}
              </datalist>
              <ul className="energy-list">
                {sorted.map((m) => {
                  const s = status(m)
                  const sev = severity(s)
                  const fig = nightsFigure(m)
                  const field = (key: 'capacity' | 'charge' | 'received', label: string) => (
                    <label>
                      {label}
                      <input type="number" min={0} inputMode="decimal" value={m[key]}
                        list={key === 'capacity' ? 'energy-capacities' : undefined}
                        onChange={(e) => update(m.id, { [key]: num(e.target.value) })} />
                    </label>
                  )
                  return (
                    <li key={m.id} className={`energy-row is-${sev}`} style={{ '--tone': TONE[sev] } as CSSProperties}>
                      <div className="energy-fig" aria-hidden="true">
                        <span className="big-num">{fig}</span>
                        <small>{fig === '?' ? 'set draw' : fig === '∞' ? 'never empty' : fig === '!' ? 'tonight' : 'nights'}</small>
                      </div>
                      <div className="energy-main">
                        <div className="energy-head">
                          <span className="energy-name">{m.name}</span>
                          <span className={STICKER[sev]}>{statusText(s)}</span>
                        </div>
                        <div className="energy-gauge">
                          <Battery m={m} />
                          <span className="energy-morning">
                            {m.draw === null ? '? kJ by morning' : <><b>{chargeAfter(m, 1)}</b> kJ by morning</>}
                          </span>
                        </div>
                        {m.draw === null ? (
                          <small className="energy-detail">
                            {!editing && (
                              <button type="button" className="energy-link" onClick={() => setDraw(m)}
                                aria-label={`Draw unknown: set it for ${m.name}`}>
                                Draw unknown: set it
                              </button>
                            )}{' '}
                            {m.charge} of {m.capacity} kJ, gets {m.received} a night
                          </small>
                        ) : (
                          <small className="energy-detail">
                            {m.charge} of {m.capacity} kJ, uses {m.draw}, gets {m.received} a night
                          </small>
                        )}
                      </div>
                      <button type="button" className="energy-x" aria-label={`Remove ${m.name}`} onClick={() => remove(m)}>×</button>
                      {editing && (
                        <fieldset className="energy-edit">
                          <legend className="visually-hidden">{m.name} numbers</legend>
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
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </section>

        <section className={`win energy-gen is-${genSev}`} aria-labelledby="energy-gen" style={{ '--tone': TONE[genSev] } as CSSProperties}>
          <h3 className="win-title" id="energy-gen">
            <span>Store generator</span>
            <span className="win-meta">−{loss} a night</span>
          </h3>
          <div className="win-body">
            <div className="energy-integ">
              <label className="energy-integ-input">
                <span>Integrity</span>
                <input type="number" min={0} value={reactor.integrity}
                  onChange={(e) => setReactor({ ...reactor, integrity: num(e.target.value) })} />
              </label>
              <span className="big-num" aria-hidden="true">{reactor.integrity}</span>
            </div>
            <div className="energy-integ-meter" aria-hidden="true"
              style={{ '--fill': `${Math.min(100, (Math.max(0, reactor.integrity) / genMax) * 100)}%`, '--mark': `${(STORE_POWER_THRESHOLD / genMax) * 100}%` } as CSSProperties}>
              <div className="energy-integ-bar"><span /></div>
              <p className="energy-integ-scale"><span>0</span><span className="energy-integ-off">{STORE_POWER_THRESHOLD} store off</span><span>{genMax}</span></p>
            </div>
            <dl className="energy-gen-facts" aria-live="polite">
              <div><dt>Stops powering the store</dt><dd>{generatorText(reactor.integrity, loss, STORE_POWER_THRESHOLD)}</dd></div>
              <div><dt>Explodes</dt><dd>{generatorText(reactor.integrity, loss, EXPLODE_THRESHOLD)}</dd></div>
            </dl>
            <p className="energy-hint">Powers the whole store, not single machines, while integrity is above {STORE_POWER_THRESHOLD}.</p>
            <details className="energy-more">
              <summary>Generator settings</summary>
              <div className="energy-settings">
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
          </div>
        </section>
      </div>

      {!empty && (
        <section className="win energy-nights" aria-labelledby="energy-sim">
          <h3 className="win-title" id="energy-sim"><span>Night by night</span></h3>
          <div className="win-body">
            <div className="energy-tools">
              <button type="button" onClick={() => setNights(nights + 1)}>Next night</button>
              {nights < SOON_NIGHTS && (
                <button type="button" onClick={() => setNights(SOON_NIGHTS)}>Show {SOON_NIGHTS} nights</button>
              )}
              {nights > 0 && <button type="button" onClick={() => setNights(0)}>Start over</button>}
              {nights === 0 && <small>See each battery and the generator morning by morning.</small>}
            </div>
            {nights > 0 && (
              <div className="energy-wrap">
                <table className="energy-sim" aria-live="polite">
                  <caption className="visually-hidden">Battery charge each morning, kJ</caption>
                  <thead>
                    <tr>
                      <th scope="col">Morning</th>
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
          </div>
        </section>
      )}

      <details className="energy-more">
        <summary>How this works / sources</summary>
        <p className="energy-sources">
          Batteries start full at {DEFAULT_CELL} kJ (a basic Energy Cell). The big figure on each machine is how many
          nights until its battery is empty; the pips show its charge, with the faded ones used up tonight.
        </p>
        <p className="energy-sources">
          The game doesn&apos;t say whether charging or use happens first in a night; this applies the difference once per
          night and keeps each battery between 0 and its max. Machines whose draw isn&apos;t known (or varies, like the
          Bottle Printer) show &quot;Needs draw&quot; until you set it.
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
