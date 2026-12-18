import { useEffect, useState, type CSSProperties, type MouseEvent } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { Icon } from '../../lib/Icon'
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
const NOTCHES = 12 // most nights marked on the generator bar
const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many)
const label = (s: Status) => (s.kind === 'unknown' ? 'Draw unknown' : statusText(s))
const swatch = (name: string) => <span className="swatch" style={{ '--swatch': machineColor(name) } as CSSProperties} aria-hidden="true" />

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
  const [nights, setNights] = useState(SOON_NIGHTS) // how many simulated mornings are shown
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
  // Closing takes the Done button away, so focus goes back to the row's chevron.
  const closeRow = (m: Machine) => {
    toggleRow(m)
    document.getElementById(`energy-open-${m.id}`)?.focus()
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
  // The generator's own state in words, beside its figure (Tonight's wording for the two shared states).
  const genSay = genUnset ? 'Not checked' : storeText === 'already' ? 'Generator off' : genWarn ? `Store off ${storeText}` : 'Powers the store'
  // One notch on the bar per night of loss: the same integrity steps the night-by-night table shows.
  const pct = (n: number) => `${Math.min(100, (Math.max(0, n) / genMax) * 100)}%`
  const notches = simulate([], reactor.integrity, loss, NOTCHES).map((n) => n.integrity).filter((n) => n > 0 && n < Math.min(genMax, reactor.integrity))

  // Headline: the machines' verdict; with no machines, the generator if it is at risk.
  const head: { sev: Severity | 'empty'; text: string } = v
    ? { sev: v.severity, text: v.text }
    : genWarn ? { sev: genSev, text: `${storeLine}.` } : { sev: 'empty', text: 'Add your machines to find out.' }
  // The verdict's one teal action once machines exist: set the first missing draw.
  const needsDraw = sorted.find((m) => m.draw === null)
  const tags = [
    dryTonight > 0 && <li key="dry" className={STICKER.tonight}>{dryTonight} run dry tonight</li>,
    count('soon') > 0 && <li key="soon" className={STICKER.soon}>{count('soon')} this week</li>,
    count('unknown') > 0 && <li key="unknown" className={STICKER.unknown}>{count('unknown')} draw unknown</li>,
    count('ok') > 0 && <li key="ok" className={STICKER.ok}>{count('ok')} fine</li>,
    v && genWarn && <li key="store" className={STICKER[genSev]}>Store power off {storeText}</li>,
    genUnset && !empty && <li key="unset" className={STICKER.unknown}>Using a new generator ({genMax})</li>,
    boomSoon && <li key="boom" className={`sticker tone-danger${(boomNights ?? 2) <= 1 ? ' is-filled' : ''}`}>Generator explodes {boomText}</li>,
  ].filter(Boolean)

  const addSelect = (
    <select className="energy-add" aria-label="Add a machine" value="" onChange={(e) => add(e.target.value)}>
      <option value="">Add a machine…</option>
      {MACHINE_PRESETS.map((p) => (
        <option key={p.name} value={p.name}>{p.name} (uses {p.draw} kJ{p.note ? `, ${p.note}` : ''})</option>
      ))}
      <option value={CUSTOM}>Other machine (type your own numbers)</option>
    </select>
  )
  // How many machines "Use my bay" would add to an empty list: says what the button does before it is pressed.
  const bayCount = empty && bayItems ? bayTargets(bayItems).filter((t) => bayDraw(t) !== 'skip').length : 0
  const bayHelp = bayCount > 0
    ? <>Your bay has {bayCount} powered {plural(bayCount, 'machine')}. This adds {bayCount === 1 ? 'it' : 'them'}, with {KJ_PER_BLOC} kJ a night per PowerBloc touching {bayCount === 1 ? 'it' : 'each'}.</>
    : <>Adds each powered machine in your bay, with {KJ_PER_BLOC} kJ a night per PowerBloc touching it.</>
  // The generator row of the night table names a state on the night it starts, not on every night after.
  const genNote = (now: number, before: number) =>
    now <= EXPLODE_THRESHOLD ? (before > EXPLODE_THRESHOLD ? 'exploded' : null)
      : now <= STORE_POWER_THRESHOLD && before > STORE_POWER_THRESHOLD ? 'store off' : null
  const undoStatus = (
    <span className="energy-undo fine" role="status">
      {undo && <>
        {undo.label}{' '}
        {undo.machines && <button type="button" onClick={() => { setMachines(undo.machines ?? machines); setUndo(null) }}>Undo</button>}
      </>}
    </span>
  )

  return (
    <div className="energy stack">
      <h2 className="visually-hidden">Energy</h2>

      {/* Phone order is DOM order: verdict, monitor, generator, night by night. From 960px the generator is the sticky side column. */}
      <div className={`split energy-desk${empty ? ' is-empty' : ''}`}>
        <section className={`win verdict ${head.sev === 'empty' ? 'tone-info' : TONE[head.sev]}`} aria-labelledby="energy-q">
          <div className="win-title">
            <span>Will my batteries last the night?</span>
          </div>
          <div className="win-body">
            <h3 className="verdict-say" id="energy-q" aria-live="polite">{head.text}</h3>
            {tags.length > 0 && <ul className="verdict-tags" aria-label="Status">{tags}</ul>}
            {empty ? (
              <div className="verdict-actions">
                {bayItems
                  ? <button type="button" className="primary" onClick={fillFromBay} aria-describedby="energy-bay-help">Use my bay</button>
                  : <a className="primary" href="#bay" aria-describedby="energy-bay-help">Lay out my Machine Bay</a>}
                <p className="fine" id="energy-bay-help">
                  {bayItems ? bayHelp : 'Your bay fills this in for you: every powered machine and the kJ its PowerBlocs give.'}
                </p>
                {undoStatus}
              </div>
            ) : needsDraw && (
              <div className="verdict-actions">
                <button type="button" className="primary" onClick={() => setDraw(needsDraw)}>Set power use for {needsDraw.name}</button>
              </div>
            )}
          </div>
        </section>

        <section className="win energy-monitor" aria-labelledby="energy-machines">
          <h3 className="win-title" id="energy-machines">
            <span>Power monitor</span>
            {!empty && <span className="win-meta">{machines.length} {plural(machines.length, 'machine')}, worst first</span>}
          </h3>
          {empty ? (
            <div className="win-body">
              <div className="empty is-dashed">
                <p>No machines yet</p>
                <p className="muted">{bayItems ? 'Use your bay above, or add them one by one.' : 'Lay out your bay, or add them here one by one.'}</p>
                {addSelect}
                <p className="fine">Batteries start full at {DEFAULT_CELL} kJ (a basic Energy Cell).</p>
              </div>
            </div>
          ) : (
            <div className="win-body">
              <div className="toolbar energy-tools">
                {addSelect}
                {bayItems && <>
                  <button type="button" onClick={fillFromBay} aria-describedby="energy-bay-help">Use my bay again</button>
                  <span id="energy-bay-help" className="visually-hidden">{bayHelp}</span>
                </>}
                <div className="toolbar-end">
                  <button type="button" aria-pressed={editAll} onClick={toggleAll}>Edit all numbers</button>
                </div>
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
                    <label className={key === 'capacity' ? 'field energy-edit-max' : 'field'}>
                      <span>{text}<span className="energy-u">, kJ</span></span>
                      <input type="number" min={0} max={key === 'charge' ? m.capacity : undefined} inputMode="decimal" value={m[key]}
                        list={key === 'capacity' ? 'energy-capacities' : undefined}
                        onChange={(e) => update(m.id, { [key]: num(e.target.value) })} />
                    </label>
                  )
                  return (
                    <li key={m.id} className={`energy-row ${TONE[sev]}${open ? ' is-open' : ''}`} onClick={(e) => rowClick(e, m)}>
                      <div className="energy-fig" aria-hidden="true">
                        <span className="big-num">{fig}</span>
                        <span className="energy-unit">{fig === '?' ? 'draw?' : fig === '!' ? 'tonight' : 'nights'}</span>
                      </div>
                      <div className="energy-main">
                        <div className="energy-head">
                          {swatch(m.name)}
                          <span className="energy-name">{m.name}</span>
                          {/* soon and ok rows: the figure and pips already say it */}
                          <span className={sev === 'soon' || sev === 'ok' ? 'visually-hidden' : STICKER[sev]}>{label(s)}</span>
                        </div>
                        <span className="fine energy-detail">
                          {m.charge} of {m.capacity} kJ{m.draw !== null && <>, uses {m.draw}</>}, gets {m.received} a night
                        </span>
                      </div>
                      <div className="energy-gauge">
                        <Battery m={m} />
                        {m.draw === null && !open ? (
                          <button type="button" className="energy-setdraw" onClick={() => setDraw(m)} aria-label={`Set power use for ${m.name}`}>
                            Set power use
                          </button>
                        ) : (
                          <span className="fine energy-morning">
                            {m.draw === null ? '? kJ by morning' : <><b>{chargeAfter(m, 1)}</b> kJ by morning</>}
                          </span>
                        )}
                      </div>
                      <div className="energy-acts">
                        {!editAll && (
                          <button type="button" id={`energy-open-${m.id}`} className="icon quiet energy-open" aria-expanded={open} aria-label={`Edit ${m.name}`} title="Edit numbers" onClick={() => toggleRow(m)}>
                            <Icon name="chevron" />
                          </button>
                        )}
                        <button type="button" className="icon quiet energy-x" aria-label={`Remove ${m.name}`} title="Remove" onClick={() => remove(m)}>
                          <Icon name="close" />
                        </button>
                      </div>
                      {open && (
                        <fieldset className="energy-edit" onKeyDown={(e) => { if (e.key === 'Escape' && !editAll) closeRow(m) }}>
                          <legend className="visually-hidden">{m.name} numbers</legend>
                          <label className="field energy-edit-name">
                            <span>Name</span>
                            <input value={m.name} onChange={(e) => update(m.id, { name: e.target.value })} />
                          </label>
                          {field('charge', 'Charge now')}
                          {field('capacity', 'Battery max')}
                          <label className="field">
                            <span>Uses a night<span className="energy-u">, kJ</span></span>
                            <input id={`energy-draw-${m.id}`} type="number" min={0} inputMode="decimal"
                              placeholder="?" value={m.draw ?? ''}
                              onChange={(e) => update(m.id, { draw: e.target.value === '' ? null : num(e.target.value) })} />
                          </label>
                          {field('received', 'Gets a night')}
                          <span className="energy-edit-end">
                            {/* phones: the row keeps one 44px button, so Remove lives here */}
                            <button type="button" className="danger energy-remove" onClick={() => remove(m)}>Remove</button>
                            {!editAll && <button type="button" className="energy-done" onClick={() => closeRow(m)}>Done</button>}
                          </span>
                        </fieldset>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </section>

        <section className={`win energy-gen split-aside ${TONE[genSev]}`} aria-labelledby="energy-gen">
          <h3 className="win-title" id="energy-gen">
            <span>Store generator</span>
            <span className="win-meta">Loses <b>{loss}</b> a night</span>
          </h3>
          <div className="win-body">
            <div className="energy-integ">
              <label htmlFor="energy-integrity">Integrity now</label>
              <span className={STICKER[genSev]} aria-live="polite">{genSay}</span>
              <span className="energy-integ-entry">
                <input id="energy-integrity" className="energy-integ-input" type="number" min={0} inputMode="decimal" value={reactor.integrity}
                  onChange={(e) => setReactor({ ...reactor, integrity: num(e.target.value) })} />
                <span className="fine">of {genMax}</span>
              </span>
            </div>
            <div className="energy-integ-meter" aria-hidden="true" style={{ '--fill': pct(reactor.integrity), '--mark': pct(STORE_POWER_THRESHOLD) } as CSSProperties}>
              <div className="energy-integ-bar">
                <span />
                {notches.map((n) => <i key={n} style={{ left: pct(n) }} />)}
              </div>
              <p className="energy-integ-scale"><span>0</span><span className="energy-integ-off">{STORE_POWER_THRESHOLD} store off</span><span>{genMax}</span></p>
            </div>
            <dl className="rows energy-gen-facts" aria-live="polite">
              <div className="row"><dt className="row-main">Stops powering the store</dt><dd className="row-end">{storeText}</dd></div>
              <div className={`row${boomNights !== null && !genUnset ? ' tone-danger' : ''}`}><dt className="row-main">Explodes</dt><dd className="row-end">{boomText}</dd></div>
            </dl>
            <p className="fine energy-hint">
              {genUnset
                ? <><b>These nights are for a new generator at {genMax}.</b> Type your integrity from the game to see yours. </>
                : <>A new one starts at {genMax}. </>}
              It powers the whole store, not single machines, while integrity is above {STORE_POWER_THRESHOLD}.
              {notches.length > 0 && <> Each notch on the bar is one night.</>}
            </p>
            <details className="energy-more">
              <summary>Generator settings</summary>
              <div className="energy-settings">
                <label className="field">
                  <span>Base loss per night</span>
                  <input type="number" min={0} value={reactor.baseLoss}
                    onChange={(e) => setReactor({ ...reactor, baseLoss: num(e.target.value) })} />
                </label>
                <label className="field">
                  <span>Electronic Parts upgrades</span>
                  <input type="number" min={0} max={REACTOR.maxUpgrades.value} value={reactor.upgrades}
                    onChange={(e) => setReactor({ ...reactor, upgrades: Math.min(REACTOR.maxUpgrades.value, num(e.target.value)) })} />
                </label>
              </div>
              <p className="fine">
                Gives adjacent batteries {reactorOutput(reactor.upgrades)} kJ a night <span className="sticker tone-unverified">Unverified</span>
              </p>
              <p className="fine">Repairs: {REACTOR.repairs.note}.</p>
            </details>
          </div>
        </section>

        {!empty && (
          <section className="win energy-nights" aria-labelledby="energy-sim">
            <h3 className="win-title" id="energy-sim">
              <span>Night by night</span>
              <span className="win-meta">kJ left each morning</span>
            </h3>
            <div className="win-body">
              <div className="toolbar energy-tools">
                <div className="energy-step" role="group" aria-label="Mornings shown">
                  <button type="button" className="icon quiet" aria-label="One night fewer" disabled={nights <= 1} onClick={() => setNights(nights - 1)}>
                    <Icon name="minus" />
                  </button>
                  <span role="status"><b>{nights}</b> {plural(nights, 'night')}</span>
                  <button type="button" className="icon quiet" aria-label="Next night" title="Next night" onClick={() => setNights(nights + 1)}>
                    <Icon name="plus" />
                  </button>
                </div>
                {nights !== SOON_NIGHTS && <button type="button" className="quiet" onClick={() => setNights(SOON_NIGHTS)}>Show {SOON_NIGHTS} nights</button>}
                <ul className="fine energy-key" aria-label="Key">
                  <li><i className="is-low" aria-hidden="true" />A quarter or less left</li>
                  <li><i className="is-empty" aria-hidden="true" />Empty</li>
                </ul>
              </div>
              <div className="table-wrap" tabIndex={0} role="region" aria-labelledby="energy-sim">
                <table className="energy-sim" style={{ '--cols': sim.length + 1 } as CSSProperties}>
                  <caption className="visually-hidden">kJ left in each battery, and the generator&apos;s integrity, morning by morning</caption>
                  <thead>
                    <tr>
                      <th scope="col">Morning</th>
                      <th scope="col">Now</th>
                      {sim.map((n) => <th scope="col" key={n.night} aria-label={`Morning ${n.night}`}>{n.night}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map((m) => (
                      <tr key={m.id}>
                        <th scope="row"><span className="energy-sim-name" title={m.name}>{swatch(m.name)}<span>{m.name}</span></span></th>
                        <td className="is-now">{chargeAfter(m, 0)}</td>
                        {sim.map((n) => {
                          if (m.draw === null) return <td key={n.night} className="is-unknown">?</td>
                          const c = n.charges[m.id]
                          return (
                            <td key={n.night} className={c === 0 ? 'is-empty' : c <= m.capacity / 4 ? 'is-low' : undefined}>
                              {c}{n.dry.includes(m.id) && <small>runs dry</small>}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                    <tr className="energy-sim-gen">
                      <th scope="row"><span className="energy-sim-name">Generator integrity</span></th>
                      <td className={`is-now${reactor.integrity <= STORE_POWER_THRESHOLD ? ' is-empty' : ''}`}>
                        {reactor.integrity}
                        {genNote(reactor.integrity, Infinity) && <small>{genNote(reactor.integrity, Infinity)}</small>}
                      </td>
                      {sim.map((n, i) => {
                        const note = genNote(n.integrity, i === 0 ? reactor.integrity : sim[i - 1].integrity)
                        return (
                          <td key={n.night} className={n.integrity <= STORE_POWER_THRESHOLD ? 'is-empty' : undefined}>
                            {n.integrity}{note && <small>{note}</small>}
                          </td>
                        )
                      })}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </div>

      <details className="disclosure energy-how">
        <summary>How this works / sources</summary>
        <div>
          <p className="fine">
            Batteries start full at {DEFAULT_CELL} kJ (a basic Energy Cell). The big figure on each machine is how many
            nights until its battery is empty; the pips show its charge, with the faded ones used up tonight. Each
            machine&apos;s swatch is its colour on the Machine Bay; green, orange and red always mean fine, soon and tonight.
          </p>
          <p className="fine">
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
          <p className="fine">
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
