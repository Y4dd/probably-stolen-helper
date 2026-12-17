import { useEffect, useState, type CSSProperties, type MouseEvent } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { CELL_PRESETS, CHARGE_SOURCES, MACHINE_PRESETS, POWER_SERVICE_NOTE, REACTOR } from './data'
import {
  chargeAfter, EXPLODE_THRESHOLD, nightsUntilIntegrity, reactorLoss, reactorOutput, STORE_POWER_THRESHOLD, type Machine,
} from './projection'
import { generatorText, severity, SOON_NIGHTS, simulate, status, statusText, verdict, worstFirst, type Severity, type Status } from './simulate'
import { applyBay, bayDraw, bayTargets, KJ_PER_BLOC, readBay } from './bay'
import { generatorSeverity, machineColor, nightsFigure, PIPS, pips, sameMachines } from './meter'
import './energy.css'

const num = (v: string) => Math.max(0, Number(v) || 0)
const CUSTOM = '__custom'
// Warning sticker per severity: filled = happens tonight, outlined = heads-up.
const STICKER = { tonight: 'sticker tone-danger is-filled', soon: 'sticker tone-warn', unknown: 'sticker tone-info', ok: 'sticker tone-ok' } as const
const TONE: Record<Severity, string> = { tonight: 'tone-danger', soon: 'tone-warn', unknown: 'tone-info', ok: 'tone-ok' }
const DEFAULT_CELL = CELL_PRESETS[0].capacity
const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many)
const label = (s: Status) => (s.kind === 'unknown' ? 'Draw unknown' : statusText(s))
const swatch = (name: string) => <span className="energy-swatch" style={{ '--part': machineColor(name) } as CSSProperties} aria-hidden="true" />

/** Battery pips like the game's: solid = left by morning, faded = used up tonight. */
function Battery({ m }: { m: Machine }) {
  const p = pips(m)
  return (
    <span className="energy-battery" aria-hidden="true">
      {Array.from({ length: PIPS }, (_, i) => <i key={i} className={i < p.morning ? 'on' : i < p.now ? 'used' : ''} />)}
    </span>
  )
}

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
    <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)
const X = 'M4 4l8 8M12 4l-8 8'
const PENCIL = 'M10.5 2.5l3 3L6 13H3v-3z'
const CHEVRON = 'M6 3.5l4.5 4.5L6 12.5'

export default function Energy() {
  const [machines, setMachines] = useLocalStorage<Machine[]>('energy:machines', [])
  const [reactor, setReactor] = useLocalStorage('energy:reactor', {
    integrity: REACTOR.startIntegrity.value,
    baseLoss: REACTOR.baseLossPerNight.value,
    upgrades: 0,
  })
  const [nights, setNights] = useState(0) // how many simulated nights are shown
  const [undo, setUndo] = useState<{ label: string; machines: Machine[] | null } | null>(null)
  const [editAll, setEditAll] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null) // one row being edited
  // Row order frozen while editing so rows don't jump (and lose focus) as numbers change; null = not editing.
  const [frozen, setFrozen] = useState<string[] | null>(null)
  const freeze = (on: boolean) => setFrozen(on ? frozen ?? worstFirst(machines).map((m) => m.id) : null)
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
    setMachines(machines.map((m) => {
      if (m.id !== id) return m
      const next = { ...m, ...patch }
      return { ...next, charge: Math.min(next.charge, next.capacity) } // a battery never holds more than its max
    }))
  const remove = (m: Machine) => {
    setUndo({ label: `Removed ${m.name}.`, machines })
    setMachines(machines.filter((x) => x.id !== m.id))
    if (openId === m.id) { setOpenId(null); if (!editAll) freeze(false) }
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
  const toggleAll = () => { setEditAll(!editAll); setOpenId(null); freeze(!editAll) }
  const toggleRow = (m: Machine) => {
    const open = openId !== m.id
    setOpenId(open ? m.id : null)
    if (!editAll) freeze(open)
  }
  const setDraw = (m: Machine) => {
    if (!editAll && openId !== m.id) toggleRow(m)
    setFocusDraw({ id: m.id })
  }
  // A click on the row's empty space opens it too; buttons, inputs and links keep their own job.
  const rowClick = (e: MouseEvent, m: Machine) => {
    if (editAll || (e.target as HTMLElement).closest('button, input, select, a, label, fieldset')) return
    toggleRow(m)
  }

  const at = (m: Machine) => { const i = frozen?.indexOf(m.id) ?? -1; return i < 0 ? Infinity : i }
  const sorted = frozen ? [...machines].sort((a, b) => at(a) - at(b)) : worstFirst(machines)
  const sim = simulate(sorted, reactor.integrity, loss, nights)
  const v = verdict(sorted)
  const empty = machines.length === 0
  const count = (k: Severity) => sorted.filter((m) => severity(status(m)) === k).length
  const dryTonight = count('tonight')

  const storeText = generatorText(reactor.integrity, loss, STORE_POWER_THRESHOLD)
  const boomText = generatorText(reactor.integrity, loss, EXPLODE_THRESHOLD)
  // Still the starting values stored on first open (same rule as Tonight): a guess, not the player's generator.
  const genUnset = reactor.integrity === REACTOR.startIntegrity.value && reactor.baseLoss === REACTOR.baseLossPerNight.value && reactor.upgrades === 0
  const genSev: Severity = genUnset ? 'unknown' : generatorSeverity(reactor.integrity, loss, STORE_POWER_THRESHOLD)
  const genWarn = genSev === 'tonight' || genSev === 'soon'
  const boomNights = nightsUntilIntegrity(reactor.integrity, loss, EXPLODE_THRESHOLD)
  const boomSoon = !genUnset && boomNights !== null && boomNights <= SOON_NIGHTS
  const genMax = REACTOR.startIntegrity.value
  const storeLine = storeText === 'already' ? 'The generator no longer powers the store' : `The generator stops powering the store ${storeText}`

  // Headline: the machines' verdict; with no machines, the generator if it is at risk.
  const head: { sev: Severity | 'empty'; text: string } = v
    ? { sev: v.severity, text: v.text }
    : genWarn ? { sev: genSev, text: `${storeLine}.` } : { sev: 'empty', text: 'Add your machines to find out.' }
  // The hero's one teal action once machines exist: set the first missing draw.
  const needsDraw = sorted.find((m) => m.draw === null)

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

      {/* The answer first, laid out like Tonight's verdict: headline, stickers, one teal button. */}
      <section className={`win energy-verdict ${head.sev === 'empty' ? 'tone-info' : TONE[head.sev]}`} aria-labelledby="energy-q">
        <div className="win-title">
          <span>Will my batteries last the night?</span>
        </div>
        <div className="win-body">
          <h3 className="energy-a" id="energy-q" aria-live="polite">{head.text}</h3>
          <ul className="energy-tally" aria-label="Status">
            {dryTonight > 0 && <li className={STICKER.tonight}>{dryTonight} run dry tonight</li>}
            {count('soon') > 0 && <li className={STICKER.soon}>{count('soon')} this week</li>}
            {count('unknown') > 0 && <li className={STICKER.unknown}>{count('unknown')} draw unknown</li>}
            {count('ok') > 0 && <li className={STICKER.ok}>{count('ok')} fine</li>}
            {v && genWarn && <li className={STICKER[genSev]}>Store power off {storeText}</li>}
            {genUnset && <li className={STICKER.unknown}>Using a new generator ({genMax})</li>}
            {boomSoon && <li className={`sticker tone-danger${(boomNights ?? 2) <= 1 ? ' is-filled' : ''}`}>Generator explodes {boomText}</li>}
          </ul>
          {empty ? (
            <div className="energy-go">
              {bayItems
                ? <button type="button" className="primary" onClick={fillFromBay} aria-describedby="energy-bay-help">Use my Machine Bay</button>
                : <a className="primary" href="#bay" aria-describedby="energy-bay-help">Lay out my Machine Bay</a>}
              <small id="energy-bay-help">
                {bayItems ? bayHelp : 'Your bay fills this in for you: every powered machine and the kJ its PowerBlocs give.'}
              </small>
              {undoStatus}
            </div>
          ) : needsDraw && (
            <div className="energy-go">
              <button type="button" className="primary" onClick={() => setDraw(needsDraw)}>Set draw for {needsDraw.name}</button>
            </div>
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
              <p className="energy-start-lead">No machines yet. Use the button above, or add them one by one.</p>
              {addSelect}
              <small>Batteries start full at {DEFAULT_CELL} kJ (a basic Energy Cell).</small>
            </div>
          ) : (
            <div className="win-body">
              <div className="energy-tools">
                {addSelect}
                {bayItems && <>
                  <button type="button" onClick={fillFromBay} aria-describedby="energy-bay-help">Update from my bay</button>
                  <span id="energy-bay-help" className="visually-hidden">{bayHelp}</span>
                </>}
                <button type="button" aria-pressed={editAll} onClick={toggleAll}>Edit all numbers</button>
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
                  const open = editAll || openId === m.id
                  const field = (key: 'capacity' | 'charge' | 'received', text: string) => (
                    <label>
                      {text}
                      <input type="number" min={0} max={key === 'charge' ? m.capacity : undefined} inputMode="decimal" value={m[key]}
                        list={key === 'capacity' ? 'energy-capacities' : undefined}
                        onChange={(e) => update(m.id, { [key]: num(e.target.value) })} />
                    </label>
                  )
                  return (
                    <li key={m.id} className={`energy-row ${TONE[sev]}${open ? ' is-open' : ''}`} onClick={(e) => rowClick(e, m)}>
                      <div className="energy-fig" aria-hidden="true">
                        <span className="big-num">{fig}</span>
                        <small>{fig === '?' ? 'draw?' : fig === '∞' ? 'never empty' : fig === '!' ? 'tonight' : 'nights'}</small>
                      </div>
                      <div className="energy-main">
                        <div className="energy-head">
                          {swatch(m.name)}
                          <span className="energy-name">{m.name}</span>
                          {/* soon and ok rows: the figure and pips already say it */}
                          <span className={sev === 'soon' || sev === 'ok' ? 'visually-hidden' : STICKER[sev]}>{label(s)}</span>
                          {m.draw === null && !open && (
                            <button type="button" className="energy-setdraw" onClick={() => setDraw(m)} aria-label={`Set draw for ${m.name}`}>
                              Set draw
                            </button>
                          )}
                        </div>
                        <div className="energy-gauge">
                          <Battery m={m} />
                          <span className="energy-morning">
                            {m.draw === null ? '? kJ by morning' : <><b>{chargeAfter(m, 1)}</b> kJ by morning</>}
                          </span>
                        </div>
                        <small className="energy-detail">
                          {m.charge} of {m.capacity} kJ{m.draw !== null && <>, uses {m.draw}</>}, gets {m.received} a night
                        </small>
                      </div>
                      <div className="energy-acts">
                        {!editAll && (
                          <button type="button" className="energy-icon" aria-expanded={open} aria-label={`Edit ${m.name}`} title="Edit" onClick={() => toggleRow(m)}>
                            <Icon d={PENCIL} />
                          </button>
                        )}
                        <button type="button" className="energy-icon energy-x" aria-label={`Remove ${m.name}`} title="Remove" onClick={() => remove(m)}>
                          <Icon d={X} />
                        </button>
                      </div>
                      {open && (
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
                          {!editAll && <button type="button" className="energy-done" onClick={() => toggleRow(m)}>Done</button>}
                        </fieldset>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </section>

        <section className={`win energy-gen ${TONE[genSev]}`} aria-labelledby="energy-gen">
          <h3 className="win-title" id="energy-gen">
            <span>Store generator</span>
            <span className="win-meta">Loses {loss} integrity a night</span>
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
              <div><dt>Stops powering the store</dt><dd>{storeText}</dd></div>
              <div className={boomNights !== null && !genUnset ? 'tone-danger' : undefined}><dt>Explodes</dt><dd>{boomText}</dd></div>
            </dl>
            <p className="energy-hint">
              {genUnset
                ? <><b>These nights are for a new generator at {genMax}.</b> Type your integrity from the game to see yours. </>
                : <>A new one starts at {genMax}. </>}
              Powers the whole store, not single machines, while integrity is above {STORE_POWER_THRESHOLD}.
            </p>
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
                      <th scope="col">Generator</th>
                      {sorted.map((m) => <th scope="col" key={m.id}>{swatch(m.name)}{m.name}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {sim.map((n) => (
                      <tr key={n.night}>
                        <th scope="row">{n.night}</th>
                        <td className={n.integrity <= STORE_POWER_THRESHOLD ? 'is-empty' : undefined}>
                          {n.integrity}
                          {n.integrity <= EXPLODE_THRESHOLD ? ' (exploded)' : n.integrity <= STORE_POWER_THRESHOLD ? ' (store unpowered)' : ''}
                        </td>
                        {sorted.map((m) => {
                          if (m.draw === null) return <td key={m.id}>?</td>
                          const c = n.charges[m.id]
                          return (
                            <td key={m.id} className={c === 0 ? 'is-empty' : c <= m.capacity / 4 ? 'is-low' : undefined}>
                              {c}{n.dry.includes(m.id) && ' (runs dry)'}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      <details className="win energy-how">
        <summary className="win-title"><Icon d={CHEVRON} />How this works / sources</summary>
        <div className="win-body">
          <p className="energy-sources">
            Batteries start full at {DEFAULT_CELL} kJ (a basic Energy Cell). The big figure on each machine is how many
            nights until its battery is empty; the pips show its charge, with the faded ones used up tonight. Each
            machine&apos;s swatch is its colour on the Machine Bay; green, orange and red always mean fine, soon and tonight.
          </p>
          <p className="energy-sources">
            The game doesn&apos;t say whether charging or use happens first in a night; this applies the difference once per
            night and keeps each battery between 0 and its max. Machines whose draw isn&apos;t known (or varies, like the
            Bottle Printer) show &quot;Draw unknown&quot; until you set it.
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
        </div>
      </details>
    </div>
  )
}
